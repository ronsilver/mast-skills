export function fuse(entries) {
	if (
		!Array.isArray(entries) ||
		entries.length < 1 ||
		entries.length > 8 ||
		entries.some(
			(e) =>
				!e ||
				!Number.isFinite(e.score) ||
				e.score < 0 ||
				e.score > 1 ||
				!Number.isFinite(e.confidence) ||
				e.confidence < 0 ||
				e.confidence > 1 ||
				typeof e.rationale !== "string" ||
				e.rationale.trim().length === 0,
		)
	)
		throw new Error("invalid_scores");
	const excludedIndices = [];
	const usable = entries.filter((entry, index) => {
		if (entry.confidence === 0) excludedIndices.push(index);
		return entry.confidence > 0;
	});
	if (!usable.length) throw new Error("insufficient_evidence");
	return calculate(usable, excludedIndices);
}

function calculate(entries, excludedIndices) {
	let x = 0.5,
		P = 1;
	const innovations = [],
		triggers = [];
	for (const { score, confidence } of entries) {
		const R = Math.max(1 - confidence, 1e-6),
			p = P + 0.01,
			d = score - x;
		innovations.push(Math.abs(d));
		const k = p / (p + R);
		x = Math.min(1, Math.max(0, x + k * d));
		P = Math.max(0, (1 - k) * p * (1 - k) + k * R * k);
	}
	if (P > 0.5 && entries.length >= 2) triggers.push("K1:high_divergence");
	if (P < 1e-15) triggers.push("K2:covariance_collapse");
	if (innovations.some((u) => u > 0.5)) triggers.push("K4:large_innovation");
	const last = innovations.slice(-3);
	if (
		entries.length >= 3 &&
		Math.max(...last) - Math.min(...last) < 0.02 &&
		P > 0.2
	)
		triggers.push("K5:no_new_information");
	return {
		excludedIndices,
		xFinal: x,
		PFinal: P,
		confidence: 1 - P,
		converged: P < 0.18,
		verdict: x >= 0.7 ? "accept" : "revise",
		triggers,
	};
}
if (import.meta.main) {
	let input = "";
	for await (const chunk of process.stdin) {
		input += chunk;
		if (Buffer.byteLength(input) > 16384) {
			process.stderr.write("invalid_scores\n");
			process.exitCode = 1;
			break;
		}
	}
	if (!process.exitCode) {
		try {
			process.stdout.write(`${JSON.stringify(fuse(JSON.parse(input)))}\n`);
		} catch (error) {
			process.stderr.write(
				error.message === "insufficient_evidence"
					? "insufficient_evidence\n"
					: "invalid_scores\n",
			);
			process.exitCode = 1;
		}
	}
}
