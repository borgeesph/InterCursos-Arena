export const DOCUMENT_TYPES = {
  rg: "RG",
  enrollmentProof: "Comprovante de matrícula",
  studentCard: "Carteirinha",
  other: "Outro documento"
};

export const DOCUMENT_STATUSES = {
  pending: "pending",
  approved: "approved",
  rejected: "rejected"
};

export const DOCUMENT_STATUS_LABELS = {
  pending: "Pendente",
  approved: "Aprovado",
  rejected: "Rejeitado"
};

export function documentTypeLabel(type) {
  return DOCUMENT_TYPES[type] || DOCUMENT_TYPES.other;
}

export function documentStatusLabel(status) {
  return DOCUMENT_STATUS_LABELS[status] || DOCUMENT_STATUS_LABELS.pending;
}

export function validateDocumentUpload(input = {}) {
  const errors = [];

  if (!input.athleteId) errors.push("Atleta não identificado.");
  if (!DOCUMENT_TYPES[input.type]) errors.push("Tipo de documento inválido.");
  if (!input.attachment?.name) errors.push("Anexe um arquivo para enviar o documento.");
  if (Number(input.attachment?.size || 0) > 5 * 1024 * 1024) {
    errors.push("O arquivo deve ter no máximo 5 MB.");
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

export function createAthleteDocument(input = {}, options = {}) {
  const now = options.now || new Date().toISOString();
  const document = {
    id: input.id || options.id,
    athleteId: input.athleteId,
    type: input.type || "other",
    status: input.status || DOCUMENT_STATUSES.pending,
    attachment: input.attachment || null,
    uploadedAt: input.uploadedAt || now,
    reviewedAt: input.reviewedAt || null,
    reviewedBy: input.reviewedBy || null
  };

  const result = validateDocumentUpload(document);
  if (!result.valid) {
    throw new Error(result.errors.join(" "));
  }

  return document;
}
