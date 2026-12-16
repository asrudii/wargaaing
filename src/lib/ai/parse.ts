/**
 * Robust parser for OpenAI-compatible responses.
 * Some gateways (e.g. 9router) append an SSE trailer like `data: [DONE]`
 * after the JSON body even for non-streaming requests, and sometimes return
 * the whole response as SSE. This handles all three shapes.
 */
export function parseOpenAiResponse(text: string): unknown {
	const trimmed = text.trim();

	try {
		return JSON.parse(trimmed);
	} catch {
		/* fall through */
	}

	// JSON followed by a trailer (e.g. `{...}data: [DONE]`).
	const firstBrace = trimmed.indexOf("{");
	if (firstBrace !== -1) {
		let depth = 0;
		let inStr = false;
		let esc = false;
		for (let i = firstBrace; i < trimmed.length; i++) {
			const c = trimmed[i];
			if (esc) {
				esc = false;
				continue;
			}
			if (c === "\\") {
				esc = true;
				continue;
			}
			if (c === '"') inStr = !inStr;
			if (inStr) continue;
			if (c === "{") depth++;
			else if (c === "}") {
				depth--;
				if (depth === 0) {
					try {
						return JSON.parse(trimmed.slice(firstBrace, i + 1));
					} catch {
						break;
					}
				}
			}
		}
	}

	// Full SSE response — collect `data: {...}` lines, ignore [DONE].
	const dataLines = trimmed
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.startsWith("data:"))
		.map((l) => l.slice(5).trim())
		.filter((l) => l && l !== "[DONE]");

	for (let i = dataLines.length - 1; i >= 0; i--) {
		try {
			return JSON.parse(dataLines[i]);
		} catch {
			/* try previous */
		}
	}

	throw new Error("Respons AI bukan JSON yang dikenal.");
}

/** Pull text content from an OpenAI-compatible chat completion. */
export function extractMessageContent(data: unknown): string {
	const d = data as {
		choices?: {
			message?: { content?: string };
			delta?: { content?: string };
		}[];
	};
	return (
		d?.choices?.[0]?.message?.content ?? d?.choices?.[0]?.delta?.content ?? ""
	);
}

/** Extract the first balanced JSON object from arbitrary model text. */
export function extractJsonObject(content: string): unknown {
	const start = content.indexOf("{");
	if (start === -1) throw new Error("AI tidak mengembalikan JSON.");

	// Walk to the matching close brace (string-aware).
	let depth = 0;
	let inStr = false;
	let esc = false;
	for (let i = start; i < content.length; i++) {
		const c = content[i];
		if (esc) {
			esc = false;
			continue;
		}
		if (c === "\\") {
			esc = true;
			continue;
		}
		if (c === '"') inStr = !inStr;
		if (inStr) continue;
		if (c === "{") depth++;
		else if (c === "}" && --depth === 0) {
			return JSON.parse(content.slice(start, i + 1));
		}
	}

	// Unterminated (model hit the token cap mid-object). Repair by closing
	// any open string/array/object so the salvageable prefix still parses.
	return JSON.parse(repairTruncatedJson(content.slice(start)));
}

/**
 * Best-effort repair of JSON cut off mid-output (model hit the token cap).
 * Truncates to the last complete element boundary (after a comma or a closed
 * container), then closes any still-open arrays/objects. Salvages the leading
 * members that DID come through so a big KK isn't lost to one missing brace.
 */
function repairTruncatedJson(s: string): string {
	// Find the last "safe" cut point: just before a top-of-tail comma, or
	// just after a closing } / ] — both guarantee a complete value precedes.
	let inStr = false;
	let esc = false;
	let safe = -1;
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if (esc) {
			esc = false;
			continue;
		}
		if (c === "\\") {
			esc = true;
			continue;
		}
		if (c === '"') {
			inStr = !inStr;
			continue;
		}
		if (inStr) continue;
		if (c === ",")
			safe = i; // exclude the comma
		else if (c === "}" || c === "]") safe = i + 1; // include the close
	}
	if (safe === -1) throw new Error("AI tidak mengembalikan JSON.");

	const head = s.slice(0, safe);

	// Re-scan the kept prefix to know which containers are still open.
	const stack: string[] = [];
	inStr = false;
	esc = false;
	for (let i = 0; i < head.length; i++) {
		const c = head[i];
		if (esc) {
			esc = false;
			continue;
		}
		if (c === "\\") {
			esc = true;
			continue;
		}
		if (c === '"') {
			inStr = !inStr;
			continue;
		}
		if (inStr) continue;
		if (c === "{") stack.push("}");
		else if (c === "[") stack.push("]");
		else if (c === "}" || c === "]") stack.pop();
	}

	let out = head;
	while (stack.length) out += stack.pop();
	return out;
}
