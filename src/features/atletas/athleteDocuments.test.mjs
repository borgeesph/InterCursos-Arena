import assert from "node:assert/strict";
import {
  createAthleteDocument,
  documentStatusLabel,
  documentTypeLabel,
  validateDocumentUpload
} from "./athleteDocuments.js";

const attachment = { name: "rg.pdf", size: 2048, type: "application/pdf" };

assert.equal(documentTypeLabel("rg"), "RG");
assert.equal(documentStatusLabel("approved"), "Aprovado");

const invalid = validateDocumentUpload({ athleteId: "", type: "rg", attachment });
assert.equal(invalid.valid, false);
assert.match(invalid.errors.join(" "), /Atleta/);

const document = createAthleteDocument({
  id: "doc-1",
  athleteId: "atl-1",
  type: "enrollmentProof",
  attachment
}, { now: "2026-05-09T00:00:00.000Z" });

assert.equal(document.status, "pending");
assert.equal(document.uploadedAt, "2026-05-09T00:00:00.000Z");

console.log("athleteDocuments tests passed");
