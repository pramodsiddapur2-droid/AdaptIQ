const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/backend").replace(
  /\/+$/,
  ""
);

export class ApiError extends Error {
  constructor(message, { status = 0, detail = null, data = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
    this.data = data;
    this.isNotImplemented = status === 501;
  }
}

function formatErrorDetail(detail, status) {
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((item) => {
        if (typeof item === "string") return item;
        const field = Array.isArray(item.loc)
          ? item.loc.filter((part) => part !== "body").join(".")
          : "";
        return field ? `${field}: ${item.msg}` : item.msg || JSON.stringify(item);
      })
      .join("; ");
  }
  return `Request failed with HTTP ${status}`;
}

async function request(path, options = {}) {
  const url = `${API_BASE_URL}${path}`;
  const headers = {
    Accept: "application/json",
    ...(options.headers || {}),
  };

  let response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch (networkError) {
    throw new ApiError(
      "Unable to reach the AdaptIQ backend. Check the configured API URL and ensure FastAPI is running.",
      { status: 0, detail: networkError.message }
    );
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else {
    const text = await response.text().catch(() => "");
    data = text ? { detail: text } : null;
  }

  if (!response.ok) {
    const proxyUnavailable =
      [502, 503, 504].includes(response.status) &&
      !contentType.includes("application/json");
    const message = proxyUnavailable
      ? "The AdaptIQ backend is unavailable. Verify the API service and production routing."
      : formatErrorDetail(data?.detail, response.status);
    throw new ApiError(message, {
      status: response.status,
      detail: data?.detail ?? message,
      data,
    });
  }

  return data;
}

// Health
export function getBackendHealth() {
  return request("/health");
}

// Materials (Document Library & Extraction)
export function listMaterials() {
  return request("/api/v1/materials");
}

export function getMaterial(materialId) {
  return request(`/api/v1/materials/${encodeURIComponent(materialId)}`);
}

export function uploadMaterial(file) {
  const formData = new FormData();
  formData.append("file", file);
  return request("/api/v1/materials", {
    method: "POST",
    body: formData,
  });
}

// Topic Intelligence & Knowledge Graph
export function identifyMaterialTopics(materialId) {
  return request(
    `/api/v1/materials/${encodeURIComponent(materialId)}/topics/identify`,
    { method: "POST" }
  );
}

export function listTopics() {
  return request("/api/v1/topics");
}

export function getTopic(topicId) {
  return request(`/api/v1/topics/${encodeURIComponent(topicId)}`);
}

export function detectTopicPrerequisites() {
  return request("/api/v1/topics/prerequisites/detect", {
    method: "POST",
  });
}

export function getKnowledgeGraph() {
  return request("/api/v1/knowledge-graph");
}

// Personalized Learning Plans & Adaptive Scheduling
export function createTrainingPlan(payload) {
  return request("/api/v1/plans", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function getTrainingPlan(planId) {
  return request(`/api/v1/plans/${encodeURIComponent(planId)}`);
}

export function adaptPlanSchedule(planId, payload) {
  return request(`/api/v1/plans/${encodeURIComponent(planId)}/schedule`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

// Progress Tracking
export function getPlanProgress(planId) {
  return request(`/api/v1/plans/${encodeURIComponent(planId)}/progress`);
}

export function updatePlanItemProgress(planId, itemId, payload) {
  return request(
    `/api/v1/plans/${encodeURIComponent(planId)}/items/${encodeURIComponent(itemId)}/progress`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
}
