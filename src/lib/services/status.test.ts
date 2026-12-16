import { describe, expect, it } from "vitest";
import { canTransition, STATUS } from "./status";

describe("verification state machine", () => {
	it("allows the happy path DRAFT → MENUNGGU → TERVERIFIKASI", () => {
		expect(canTransition(STATUS.DRAFT, STATUS.MENUNGGU)).toBe(true);
		expect(canTransition(STATUS.MENUNGGU, STATUS.TERVERIFIKASI)).toBe(true);
	});

	it("allows reject then resubmit", () => {
		expect(canTransition(STATUS.MENUNGGU, STATUS.PERBAIKAN)).toBe(true);
		expect(canTransition(STATUS.PERBAIKAN, STATUS.MENUNGGU)).toBe(true);
	});

	it("drops verified data back to MENUNGGU on edit (§7.1)", () => {
		expect(canTransition(STATUS.TERVERIFIKASI, STATUS.MENUNGGU)).toBe(true);
	});

	it("rejects illegal jumps", () => {
		expect(canTransition(STATUS.DRAFT, STATUS.TERVERIFIKASI)).toBe(false);
		expect(canTransition(STATUS.TERVERIFIKASI, STATUS.PERBAIKAN)).toBe(false);
	});
});
