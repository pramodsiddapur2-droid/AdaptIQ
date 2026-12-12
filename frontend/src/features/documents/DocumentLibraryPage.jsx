import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CloudUpload,
  FileText,
  FileUp,
  Loader2,
  Search,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import EmptyState from "../../components/EmptyState.jsx";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useWorkspace } from "../../context/WorkspaceContext.jsx";
import {
  getMaterial,
  identifyMaterialTopics,
  uploadMaterial,
} from "../../services/api.js";

const SUPPORTED_EXTENSIONS = new Set(["pdf", "docx"]);

function formatTimestamp(iso) {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusBadgeTone(status) {
  if (status === "completed") return "success";
  if (status === "processing") return "primary";
  if (status === "queued") return "warning";
  if (status === "failed") return "danger";
  return "neutral";
}

export default function DocumentLibraryPage({ mode = "library" }) {
  const {
    materials,
    materialsLoading,
    materialsError,
    refreshMaterials,
    topics,
    refreshKnowledge,
    globalSearch,
    setActivePage,
    notify,
  } = useWorkspace();

  const fileInputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [localSearch, setLocalSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  const [uploading, setUploading] = useState(false);
  const [uploadQueue, setUploadQueue] = useState([]);
  const [uploadBanner, setUploadBanner] = useState(null);

  const [selectedId, setSelectedId] = useState(null);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const [identifyingId, setIdentifyingId] = useState(null);
  const [identifyError, setIdentifyError] = useState("");

  // Auto-select first material when list loads
  useEffect(() => {
    if (!selectedId && materials.length > 0) {
      setSelectedId(materials[0].id);
    }
  }, [materials, selectedId]);

  // Fetch material detail + chunks + linked topics when selectedId changes
  useEffect(() => {
    if (!selectedId) {
      setSelectedDetail(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    setDetailError("");
    setIdentifyError("");
    getMaterial(selectedId)
      .then((detail) => {
        if (active) setSelectedDetail(detail);
      })
      .catch((error) => {
        if (active) setDetailError(error.message || "Failed to load document details.");
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  const effectiveQuery = (localSearch || globalSearch).trim().toLowerCase();

  const filteredMaterials = useMemo(() => {
    return materials.filter((item) => {
      if (typeFilter !== "all" && item.file_type !== typeFilter) return false;
      if (!effectiveQuery) return true;
      return (
        item.filename.toLowerCase().includes(effectiveQuery) ||
        item.file_type.toLowerCase().includes(effectiveQuery) ||
        item.extraction_status.toLowerCase().includes(effectiveQuery) ||
        item.sha256_hash.toLowerCase().includes(effectiveQuery)
      );
    });
  }, [materials, typeFilter, effectiveQuery]);

  async function processFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    setUploadBanner(null);
    setUploading(true);

    const results = [];
    for (const file of files) {
      const ext = (file.name.split(".").pop() || "").toLowerCase();
      if (!SUPPORTED_EXTENSIONS.has(ext)) {
        const msg = `Unsupported file "${file.name}". Only PDF and DOCX files are supported.`;
        results.push({
          filename: file.name,
          status: "error",
          message: msg,
        });
        notify({ type: "error", title: "Unsupported file type", message: msg });
        continue;
      }

      setUploadQueue((prev) => [
        { filename: file.name, status: "uploading", message: "Extracting text & computing SHA-256..." },
        ...prev.slice(0, 4),
      ]);

      try {
        const res = await uploadMaterial(file);
        if (res.duplicate) {
          const msg = `Exact SHA-256 match with existing document (${res.filename}). Reused stored chunks.`;
          results.push({
            filename: file.name,
            status: "duplicate",
            message: msg,
            materialId: res.duplicate_of || res.id,
          });
          setSelectedId(res.duplicate_of || res.id);
          notify({
            type: "warning",
            title: "Duplicate document detected",
            message: msg,
          });
        } else {
          const msg = `Uploaded and extracted (${res.extraction_status}).`;
          results.push({
            filename: file.name,
            status: "success",
            message: msg,
            materialId: res.id,
          });
          setSelectedId(res.id);
          notify({
            type: "success",
            title: "Document uploaded",
            message: `${res.filename} extracted successfully.`,
          });
        }
      } catch (error) {
        const msg = error.message || "Failed to upload document.";
        results.push({
          filename: file.name,
          status: "error",
          message: msg,
        });
        notify({
          type: "error",
          title: `Upload failed (${file.name})`,
          message: msg,
        });
      }
    }

    setUploadQueue(results);
    const hasErrors = results.some((r) => r.status === "error");
    const dupCount = results.filter((r) => r.status === "duplicate").length;
    const okCount = results.filter((r) => r.status === "success").length;
    setUploadBanner({
      type: hasErrors && okCount === 0 && dupCount === 0 ? "error" : dupCount > 0 ? "warning" : "success",
      summary: `${okCount} uploaded, ${dupCount} duplicate(s) matched, ${results.filter((r) => r.status === "error").length} failed.`,
      items: results,
    });

    await refreshMaterials();
    setUploading(false);
  }

  async function handleIdentifyTopics(materialId) {
    if (!materialId) return;
    setIdentifyingId(materialId);
    setIdentifyError("");
    try {
      const res = await identifyMaterialTopics(materialId);
      await Promise.all([refreshMaterials(), refreshKnowledge()]);
      const refreshedDetail = await getMaterial(materialId);
      setSelectedDetail(refreshedDetail);
      notify({
        type: "success",
        title: "Topics identified",
        message: `Identified ${res.identified_count} topic(s) and updated prerequisite links.`,
      });
    } catch (error) {
      const msg = error.message || "Topic identification failed.";
      setIdentifyError(msg);
      notify({
        type: "error",
        title: "Topic identification failed",
        message: msg,
      });
    } finally {
      setIdentifyingId(null);
    }
  }

  const completedCount = materials.filter(
    (m) => m.extraction_status === "completed"
  ).length;
  const pdfCount = materials.filter((m) => m.file_type === "pdf").length;
  const docxCount = materials.filter((m) => m.file_type === "docx").length;

  const pipelineStages = [
    {
      key: "INGEST",
      title: "Ingest",
      desc: "Validate PDF/DOCX & compute SHA-256 fingerprint.",
      active: materials.length > 0,
      tone: "success",
    },
    {
      key: "EXTRACT",
      title: "Extract Chunks",
      desc: "PyMuPDF pages & python-docx sections/tables.",
      active: completedCount > 0,
      tone: "success",
    },
    {
      key: "DEDUPLICATE",
      title: "Deduplicate",
      desc: "Exact SHA-256 hash check prevents duplicate storage.",
      active: materials.length > 0,
      tone: "success",
    },
    {
      key: "IDENTIFY",
      title: "Identify Topics",
      desc: "Rule-based catalog + heading extraction with rationale.",
      active: topics.length > 0,
      tone: topics.length > 0 ? "success" : "primary",
    },
    {
      key: "PREREQUISITES",
      title: "Map Prerequisites",
      desc: "Deterministic dependency edges & cycle validation.",
      active: topics.length > 0,
      tone: topics.length > 0 ? "success" : "secondary",
    },
    {
      key: "PLAN",
      title: "Sequence & Schedule",
      desc: "Topological ordering & daily hour allocation.",
      active: false,
      tone: "secondary",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-[26px] md:text-[32px] font-bold tracking-tight text-on-surface">
            {mode === "pipeline"
              ? "Knowledge Processing Pipeline"
              : "Your knowledge, finally connected."}
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            {mode === "pipeline"
              ? "Inspect extracted document chunks and run deterministic topic identification before generating a learning plan."
              : "Upload PDF and DOCX technical materials, inspect extracted chunks, and identify topics."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            multiple
            className="hidden"
            onChange={(e) => {
              processFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary font-label text-[13px] font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity"
          >
            {uploading ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <UploadFileIcon />
            )}
            <span>{uploading ? "Processing..." : "Upload PDF / DOCX"}</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePage(mode === "pipeline" ? "library" : "pipeline")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-surface-elevated border border-outline text-on-surface font-label text-[13px] font-medium hover:border-primary transition-colors"
          >
            <span>{mode === "pipeline" ? "Document Library" : "Processing Pipeline"}</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </section>

      {/* Pipeline First when in Pipeline Mode */}
      {mode === "pipeline" && (
        <PipelineSection
          stages={pipelineStages}
          materialsCount={materials.length}
          topicsCount={topics.length}
          onOpenRoadmap={() => setActivePage("roadmap")}
        />
      )}

      {/* Upload + Health Summary Split (Library mode or always accessible) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Dropzone */}
        <section
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            processFiles(e.dataTransfer.files);
          }}
          className={`xl:col-span-8 bg-surface-card border-2 border-dashed rounded-lg p-6 lg:p-8 flex flex-col items-center justify-center text-center gap-3 transition-colors ${
            dragActive ? "border-primary bg-primary-container/15" : "border-outline"
          }`}
        >
          <div className="w-12 h-12 rounded-lg bg-surface-elevated border border-outline flex items-center justify-center text-secondary">
            {uploading ? (
              <Loader2 size={24} className="animate-spin text-primary" />
            ) : (
              <CloudUpload size={24} />
            )}
          </div>
          <div className="max-w-lg flex flex-col gap-1">
            <h2 className="font-headline text-[17px] font-semibold text-on-surface">
              Drop PDF or DOCX technical documents here
            </h2>
            <p className="font-body text-[13px] text-on-surface-variant">
              AdaptIQ extracts text chunks with page/section metadata, checks SHA-256 hashes for exact duplicates, and stores chunks in SQLite.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="px-2.5 py-1 rounded bg-surface-elevated border border-outline-subtle font-mono text-[11px] text-on-surface">
              .PDF supported
            </span>
            <span className="px-2.5 py-1 rounded bg-surface-elevated border border-outline-subtle font-mono text-[11px] text-on-surface">
              .DOCX supported
            </span>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1 rounded bg-primary-container border border-primary/40 text-on-primary-container font-label text-[12px] font-semibold hover:opacity-90"
            >
              Browse files
            </button>
          </div>

          {uploadBanner && (
            <div
              className={`mt-2 w-full max-w-xl rounded-md border p-3 text-left text-[12px] ${
                uploadBanner.type === "error"
                  ? "bg-danger-container/40 border-danger/50 text-on-danger-container"
                  : uploadBanner.type === "warning"
                    ? "bg-warning-container/40 border-warning/50 text-on-warning-container"
                    : "bg-success-container/40 border-success/50 text-on-success-container"
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span>{uploadBanner.summary}</span>
                <button
                  type="button"
                  onClick={() => setUploadBanner(null)}
                  aria-label="Close upload summary"
                >
                  <X size={14} />
                </button>
              </div>
              <ul className="mt-1.5 space-y-1 text-[11px] opacity-90">
                {uploadBanner.items.map((item, idx) => (
                  <li key={`${item.filename}-${idx}`}>
                    <span className="font-mono">{item.filename}</span>: {item.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Live Library Stats Widget */}
        <section className="xl:col-span-4 bg-surface-card border border-outline rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-[16px] font-semibold text-on-surface">
              Library Status
            </h2>
            <StatusBadge tone={completedCount === materials.length && materials.length > 0 ? "success" : "neutral"} mono>
              {completedCount}/{materials.length} extracted
            </StatusBadge>
          </div>

          <div className="p-3 rounded-md bg-surface border border-outline-subtle flex flex-col gap-2">
            <div className="flex items-center justify-between font-label text-[11px] text-on-surface-variant">
              <span>Extraction Completion</span>
              <span className="font-mono text-on-surface">
                {materials.length > 0
                  ? `${Math.round((completedCount / materials.length) * 100)}%`
                  : "0%"}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-surface-elevated overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{
                  width: `${
                    materials.length > 0
                      ? (completedCount / materials.length) * 100
                      : 0
                  }%`,
                }}
              />
            </div>
            <p className="font-body text-[11px] text-on-surface-variant">
              Exact file duplicates are automatically caught via SHA-256 hashing.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-2.5 rounded bg-surface border border-outline-subtle">
              <p className="font-label text-[11px] text-on-surface-variant">
                Total Files
              </p>
              <p className="font-mono text-[18px] font-semibold text-on-surface tabular-nums">
                {materials.length}
              </p>
            </div>
            <div className="p-2.5 rounded bg-surface border border-outline-subtle">
              <p className="font-label text-[11px] text-on-surface-variant">
                Topics Found
              </p>
              <p className="font-mono text-[18px] font-semibold text-primary tabular-nums">
                {topics.length}
              </p>
            </div>
            <div className="p-2.5 rounded bg-surface border border-outline-subtle">
              <p className="font-label text-[11px] text-on-surface-variant">
                PDF Sources
              </p>
              <p className="font-mono text-[18px] font-semibold text-secondary tabular-nums">
                {pdfCount}
              </p>
            </div>
            <div className="p-2.5 rounded bg-surface border border-outline-subtle">
              <p className="font-label text-[11px] text-on-surface-variant">
                DOCX Sources
              </p>
              <p className="font-mono text-[18px] font-semibold text-success tabular-nums">
                {docxCount}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Pipeline Section when in Library mode */}
      {mode === "library" && (
        <PipelineSection
          stages={pipelineStages}
          materialsCount={materials.length}
          topicsCount={topics.length}
          onOpenRoadmap={() => setActivePage("roadmap")}
        />
      )}

      {/* Document Table + Inspector Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Document Library Table */}
        <section className="xl:col-span-7 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="font-headline text-[17px] font-semibold text-on-surface">
                Uploaded Documents
              </h2>
              <span className="font-mono text-[12px] text-on-surface-variant tabular-nums">
                ({filteredMaterials.length})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search
                  size={14}
                  className="text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="search"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder="Search filename or hash..."
                  className="pl-8 pr-3 py-1.5 rounded bg-surface-card border border-outline text-[12px] text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-0"
                />
              </div>
              <div className="inline-flex items-center rounded bg-surface-card border border-outline p-0.5 text-[11px] font-label">
                {["all", "pdf", "docx"].map((ft) => (
                  <button
                    key={ft}
                    type="button"
                    onClick={() => setTypeFilter(ft)}
                    className={`px-2.5 py-1 rounded uppercase transition-colors ${
                      typeFilter === ft
                        ? "bg-surface-elevated text-on-surface border border-outline"
                        : "text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    {ft}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {materialsError && (
            <div className="rounded-md border border-danger/50 bg-danger-container/40 p-3 text-[13px] text-on-danger-container flex items-center gap-2">
              <AlertCircle size={16} />
              <span>{materialsError}</span>
            </div>
          )}

          {materialsLoading ? (
            <div className="bg-surface-card border border-outline rounded-lg p-8 flex items-center justify-center gap-2 text-on-surface-variant text-[13px]">
              <Loader2 size={16} className="animate-spin text-primary" />
              <span>Loading uploaded documents...</span>
            </div>
          ) : filteredMaterials.length === 0 ? (
            <EmptyState
              icon={FileText}
              title={
                materials.length === 0
                  ? "No documents uploaded yet"
                  : "No matching documents"
              }
              description={
                materials.length === 0
                  ? "Upload a PDF or DOCX technical document above to extract content chunks and identify topics."
                  : "Try clearing the search query or file type filter."
              }
              actionLabel={materials.length === 0 ? "Upload Document" : "Clear Filter"}
              onAction={() => {
                if (materials.length === 0) {
                  fileInputRef.current?.click();
                } else {
                  setLocalSearch("");
                  setTypeFilter("all");
                }
              }}
            />
          ) : (
            <div className="w-full bg-surface-card border border-outline rounded-md overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[580px]">
                <thead>
                  <tr className="border-b border-outline bg-surface-elevated">
                    <th className="px-4 py-3 font-label text-[12px] font-medium text-on-surface-variant">
                      Document name
                    </th>
                    <th className="px-3 py-3 font-label text-[12px] font-medium text-on-surface-variant">
                      Type
                    </th>
                    <th className="px-3 py-3 font-label text-[12px] font-medium text-on-surface-variant">
                      Uploaded
                    </th>
                    <th className="px-3 py-3 font-label text-[12px] font-medium text-on-surface-variant">
                      Status
                    </th>
                    <th className="px-4 py-3 font-label text-[12px] font-medium text-on-surface-variant text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-subtle">
                  {filteredMaterials.map((doc) => {
                    const isSelected = doc.id === selectedId;
                    const isIdentifying = identifyingId === doc.id;
                    return (
                      <tr
                        key={doc.id}
                        onClick={() => setSelectedId(doc.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-primary-container/25"
                            : "hover:bg-surface-elevated"
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText
                              size={15}
                              className={
                                doc.file_type === "pdf"
                                  ? "text-danger shrink-0"
                                  : "text-secondary shrink-0"
                              }
                            />
                            <div className="min-w-0">
                              <p className="font-body text-[13px] font-medium text-on-surface truncate max-w-[230px]">
                                {doc.filename}
                              </p>
                              <p className="font-mono text-[10px] text-on-surface-variant truncate max-w-[180px]">
                                sha256:{doc.sha256_hash.slice(0, 12)}...
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] uppercase text-on-surface-variant">
                          {doc.file_type}
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-on-surface-variant whitespace-nowrap">
                          {formatTimestamp(doc.created_at)}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge tone={statusBadgeTone(doc.extraction_status)}>
                            {doc.extraction_status}
                          </StatusBadge>
                        </td>
                        <td
                          className="px-4 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            disabled={
                              isIdentifying || doc.extraction_status !== "completed"
                            }
                            onClick={() => {
                              setSelectedId(doc.id);
                              handleIdentifyTopics(doc.id);
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-elevated border border-outline hover:border-primary text-[11px] font-label font-medium text-on-surface disabled:opacity-50 transition-colors"
                          >
                            {isIdentifying ? (
                              <Loader2 size={12} className="animate-spin text-primary" />
                            ) : (
                              <Sparkles size={12} className="text-primary" />
                            )}
                            <span>{isIdentifying ? "Analyzing..." : "Identify Topics"}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Document Processing & Extraction Inspector */}
        <aside className="xl:col-span-5 bg-surface-card border border-outline rounded-lg p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-outline-subtle pb-3">
            <div>
              <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                Extraction &amp; Topic Inspector
              </h2>
              <p className="font-body text-[12px] text-on-surface-variant">
                Chunks and identified topics from SQLite
              </p>
            </div>
            {selectedDetail && (
              <StatusBadge tone={statusBadgeTone(selectedDetail.extraction_status)}>
                {selectedDetail.extraction_status}
              </StatusBadge>
            )}
          </div>

          {!selectedId ? (
            <p className="font-body text-[13px] text-on-surface-variant py-6 text-center">
              Select a document from the table to inspect extracted chunks and topics.
            </p>
          ) : detailLoading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-on-surface-variant text-[13px]">
              <Loader2 size={16} className="animate-spin text-primary" />
              <span>Loading extraction results...</span>
            </div>
          ) : detailError ? (
            <div className="rounded-md border border-danger/50 bg-danger-container/40 p-3 text-[12px] text-on-danger-container">
              {detailError}
            </div>
          ) : selectedDetail ? (
            <div className="flex flex-col gap-4">
              <div className="p-3 rounded-md bg-surface border border-outline-subtle flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-title text-[14px] font-semibold text-on-surface truncate">
                    {selectedDetail.filename}
                  </span>
                  <span className="font-mono text-[11px] uppercase text-secondary">
                    {selectedDetail.file_type}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-on-surface-variant break-all">
                  SHA-256: {selectedDetail.sha256_hash}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="font-mono text-[11px] text-on-surface-variant">
                    {selectedDetail.chunks?.length || 0} extracted chunk(s) ·{" "}
                    {selectedDetail.topics?.length || 0} linked topic(s)
                  </span>
                  <button
                    type="button"
                    disabled={identifyingId === selectedDetail.id}
                    onClick={() => handleIdentifyTopics(selectedDetail.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-primary text-on-primary font-label text-[12px] font-semibold hover:opacity-90 disabled:opacity-60"
                  >
                    {identifyingId === selectedDetail.id ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Sparkles size={13} />
                    )}
                    <span>
                      {selectedDetail.topics?.length > 0
                        ? "Re-run Topic Identification"
                        : "Identify Topics"}
                    </span>
                  </button>
                </div>
              </div>

              {identifyError && (
                <div className="rounded-md border border-danger/50 bg-danger-container/40 p-3 text-[12px] text-on-danger-container flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{identifyError}</span>
                </div>
              )}

              {/* Linked Topics */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Identified Topics ({selectedDetail.topics?.length || 0})
                  </span>
                  {selectedDetail.topics?.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActivePage("graph")}
                      className="font-label text-[11px] text-secondary hover:underline"
                    >
                      Inspect in Graph →
                    </button>
                  )}
                </div>

                {selectedDetail.topics?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedDetail.topics.map((topic) => (
                      <span
                        key={topic.id}
                        title={topic.rationale || topic.description || topic.name}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-surface-elevated border border-outline text-[12px] text-on-surface"
                      >
                        <Tag size={11} className="text-primary" />
                        <span>{topic.name}</span>
                        {topic.is_foundational && (
                          <span className="font-mono text-[10px] text-success">
                            · F
                          </span>
                        )}
                        {topic.is_production_critical && (
                          <span className="font-mono text-[10px] text-danger">
                            · CRIT
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="font-body text-[12px] text-on-surface-variant p-2.5 rounded bg-surface border border-outline-subtle">
                    No topics identified for this document yet. Click &ldquo;Identify Topics&rdquo; to run rule-based analysis.
                  </p>
                )}
              </div>

              {/* Extracted Chunks Preview */}
              <div className="flex flex-col gap-2">
                <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                  Extracted Content Chunks ({selectedDetail.chunks?.length || 0})
                </span>
                <div className="max-h-[300px] overflow-y-auto flex flex-col gap-2 pr-1">
                  {(selectedDetail.chunks || []).map((chunk) => (
                    <div
                      key={chunk.id}
                      className="p-3 rounded-md bg-surface border border-outline-subtle flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-secondary">
                        <span>
                          Chunk #{chunk.chunk_index + 1}
                          {chunk.section_label ? ` · ${chunk.section_label}` : ""}
                        </span>
                        {chunk.page_number != null && (
                          <span className="text-on-surface-variant">
                            Page {chunk.page_number}
                          </span>
                        )}
                      </div>
                      <p className="font-body text-[12px] text-on-surface-variant leading-relaxed line-clamp-4">
                        {chunk.extracted_text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function UploadFileIcon() {
  return <FileUp size={16} aria-hidden="true" />;
}

function PipelineSection({ stages, materialsCount, topicsCount, onOpenRoadmap }) {
  return (
    <section className="bg-surface-card border border-outline rounded-lg p-5 flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-headline text-[16px] font-semibold text-on-surface">
            Stage 1: Knowledge Processing Pipeline
          </h2>
          <p className="font-body text-[13px] text-on-surface-variant">
            Deterministic extraction, SHA-256 deduplication, and rule-based topic/prerequisite mapping.
          </p>
        </div>
        <StatusBadge tone="primary" mono>
          {materialsCount} docs · {topicsCount} topics
        </StatusBadge>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        {stages.map((stage) => {
          const borderCls =
            stage.tone === "success"
              ? "border-success/60 bg-surface"
              : stage.tone === "primary"
                ? "border-primary/70 bg-surface-elevated"
                : "border-outline bg-surface";
          const titleColor =
            stage.tone === "success"
              ? "text-success"
              : stage.tone === "primary"
                ? "text-on-primary-container"
                : "text-secondary";
          return (
            <div
              key={stage.key}
              className={`p-3 rounded-md border flex flex-col gap-1.5 ${borderCls}`}
            >
              <div className="flex items-center justify-between">
                <span className={`font-mono text-[11px] font-semibold ${titleColor}`}>
                  {stage.key}
                </span>
                <CheckCircle2
                  size={14}
                  className={stage.active ? "text-success" : "text-muted"}
                />
              </div>
              <p className="font-title text-[13px] font-semibold text-on-surface">
                {stage.title}
              </p>
              <p className="font-body text-[12px] text-on-surface-variant leading-snug">
                {stage.desc}
              </p>
            </div>
          );
        })}
      </div>

      <div className="p-3 rounded-md bg-surface border border-outline flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ArrowRight size={16} className="text-secondary shrink-0" />
          <p className="font-body text-[13px] text-on-surface-variant">
            <span className="text-on-surface font-medium">
              Stage 2 — Learning Plan Generation:
            </span>{" "}
            Once topics are identified, generate a prerequisite-ordered roadmap around your daily study hours.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenRoadmap}
          className="px-3 py-1.5 rounded bg-surface-elevated border border-outline font-label text-[12px] font-medium text-on-surface hover:border-primary shrink-0"
        >
          Open Plan Builder →
        </button>
      </div>
    </section>
  );
}
