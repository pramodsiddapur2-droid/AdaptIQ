import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ApiError,
  getBackendHealth,
  getKnowledgeGraph,
  getPlanProgress,
  getTrainingPlan,
  listMaterials,
  listTopics,
  updatePlanItemProgress,
} from "../services/api.js";

const ACTIVE_PLAN_STORAGE_KEY = "adaptiq_active_plan_id";
const PLAN_HISTORY_STORAGE_KEY = "adaptiq_plan_history";

const WorkspaceContext = createContext(null);

function readSavedPlanHistory() {
  try {
    const raw = window.localStorage.getItem(PLAN_HISTORY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function WorkspaceProvider({ children }) {
  const [activePage, setActivePage] = useState("dashboard");
  const [globalSearch, setGlobalSearch] = useState("");

  const [backendStatus, setBackendStatus] = useState("checking");
  const [materials, setMaterials] = useState([]);
  const [materialsTotal, setMaterialsTotal] = useState(0);
  const [materialsLoading, setMaterialsLoading] = useState(true);
  const [materialsError, setMaterialsError] = useState("");

  const [topics, setTopics] = useState([]);
  const [knowledgeGraph, setKnowledgeGraph] = useState({ nodes: [], edges: [] });
  const [knowledgeLoading, setKnowledgeLoading] = useState(true);
  const [knowledgeError, setKnowledgeError] = useState("");

  const [activePlan, setActivePlanState] = useState(null);
  const [planHistory, setPlanHistory] = useState(() => readSavedPlanHistory());
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState("");

  const [planProgress, setPlanProgress] = useState(null);
  const [progressLoading, setProgressLoading] = useState(false);
  const [progressError, setProgressError] = useState("");

  const [toasts, setToasts] = useState([]);
  const toastTimers = useRef(new Map());
  const progressRequestId = useRef(0);

  const dismissToast = useCallback((id) => {
    const timer = toastTimers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      toastTimers.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    ({ type = "info", title, message, duration = 4200 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
      if (duration > 0) {
        const timer = window.setTimeout(() => dismissToast(id), duration);
        toastTimers.current.set(id, timer);
      }
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = toastTimers.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const refreshHealth = useCallback(async () => {
    try {
      const res = await getBackendHealth();
      setBackendStatus(res?.status === "ok" ? "online" : "offline");
      return true;
    } catch {
      setBackendStatus("offline");
      return false;
    }
  }, []);

  const refreshMaterials = useCallback(async () => {
    setMaterialsLoading(true);
    setMaterialsError("");
    try {
      const data = await listMaterials();
      setMaterials(data.items || []);
      setMaterialsTotal(data.total ?? (data.items ? data.items.length : 0));
      return true;
    } catch (error) {
      setMaterialsError(error.message || "Failed to load materials.");
      return false;
    } finally {
      setMaterialsLoading(false);
    }
  }, []);

  const refreshKnowledge = useCallback(async () => {
    setKnowledgeLoading(true);
    setKnowledgeError("");
    try {
      const [topicsRes, graphRes] = await Promise.all([
        listTopics(),
        getKnowledgeGraph(),
      ]);
      setTopics(topicsRes.items || []);
      setKnowledgeGraph({
        nodes: graphRes.nodes || [],
        edges: graphRes.edges || [],
      });
      return true;
    } catch (error) {
      setKnowledgeError(error.message || "Failed to load topic intelligence.");
      return false;
    } finally {
      setKnowledgeLoading(false);
    }
  }, []);

  const savePlanMetadata = useCallback((plan) => {
    if (!plan?.id) return;
    try {
      window.localStorage.setItem(ACTIVE_PLAN_STORAGE_KEY, plan.id);
    } catch {
      // ignore storage errors
    }
    setPlanHistory((prev) => {
      const entry = {
        id: plan.id,
        learner_goal: plan.learner_goal,
        available_hours_per_day: plan.available_hours_per_day,
        target_duration_days: plan.target_duration_days,
        created_at: plan.created_at,
      };
      const updated = [entry, ...prev.filter((item) => item.id !== plan.id)].slice(
        0,
        8
      );
      try {
        window.localStorage.setItem(
          PLAN_HISTORY_STORAGE_KEY,
          JSON.stringify(updated)
        );
      } catch {
        // ignore storage errors
      }
      return updated;
    });
  }, []);

  const refreshPlanProgress = useCallback(async (planId) => {
    const requestId = progressRequestId.current + 1;
    progressRequestId.current = requestId;
    if (!planId) {
      setPlanProgress(null);
      setProgressLoading(false);
      setProgressError("");
      return null;
    }

    setProgressLoading(true);
    setPlanProgress(null);
    setProgressError("");
    try {
      const progress = await getPlanProgress(planId);
      if (progressRequestId.current === requestId) {
        setPlanProgress(progress);
      }
      return progress;
    } catch (error) {
      if (progressRequestId.current === requestId) {
        setPlanProgress(null);
        setProgressError(error.message || "Could not load learning progress.");
      }
      return null;
    } finally {
      if (progressRequestId.current === requestId) {
        setProgressLoading(false);
      }
    }
  }, []);

  const updateActivityProgress = useCallback(
    async (planId, itemId, payload) => {
      const updated = await updatePlanItemProgress(planId, itemId, payload);
      setPlanProgress((current) => {
        if (!current || current.plan_id !== planId) return current;
        const entries = current.entries.filter(
          (entry) => entry.plan_item_id !== itemId
        );
        entries.push(updated);
        const completedItems = entries.filter(
          (entry) => entry.status === "completed"
        ).length;
        return {
          ...current,
          entries,
          completed_items: completedItems,
          completion_percentage: current.total_items
            ? Number(
                ((completedItems / current.total_items) * 100).toFixed(2)
              )
            : 0,
          hours_completed: entries.reduce(
            (total, entry) => total + entry.hours_completed,
            0
          ),
        };
      });
      await refreshPlanProgress(planId);
      return updated;
    },
    [refreshPlanProgress]
  );

  const setActivePlan = useCallback(
    (plan) => {
      setActivePlanState(plan);
      setPlanError("");
      if (plan) {
        savePlanMetadata(plan);
        refreshPlanProgress(plan.id);
      } else {
        refreshPlanProgress(null);
      }
    },
    [refreshPlanProgress, savePlanMetadata]
  );

  const loadPlan = useCallback(
    async (planId) => {
      if (!planId) return null;
      setPlanLoading(true);
      setPlanError("");
      try {
        const plan = await getTrainingPlan(planId);
        setActivePlan(plan);
        return plan;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          try {
            if (window.localStorage.getItem(ACTIVE_PLAN_STORAGE_KEY) === planId) {
              window.localStorage.removeItem(ACTIVE_PLAN_STORAGE_KEY);
            }
          } catch {
            // ignore
          }
          setPlanHistory((prev) => prev.filter((item) => item.id !== planId));
          setActivePlanState(null);
        }
        setPlanError(error.message || "Could not load training plan.");
        return null;
      } finally {
        setPlanLoading(false);
      }
    },
    [setActivePlan]
  );

  const refreshAll = useCallback(async () => {
    const [healthAvailable, materialsLoaded, knowledgeLoaded] =
      await Promise.all([
        refreshHealth(),
        refreshMaterials(),
        refreshKnowledge(),
      ]);
    const savedPlanId = (() => {
      try {
        return window.localStorage.getItem(ACTIVE_PLAN_STORAGE_KEY);
      } catch {
        return null;
      }
    })();
    let planLoaded = true;
    if (savedPlanId) {
      planLoaded = Boolean(await loadPlan(savedPlanId));
    }
    return healthAvailable && materialsLoaded && knowledgeLoaded && planLoaded;
  }, [loadPlan, refreshHealth, refreshKnowledge, refreshMaterials]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  return (
    <WorkspaceContext.Provider
      value={{
        activePage,
        setActivePage,
        globalSearch,
        setGlobalSearch,
        backendStatus,
        refreshHealth,
        materials,
        materialsTotal,
        materialsLoading,
        materialsError,
        refreshMaterials,
        topics,
        knowledgeGraph,
        knowledgeLoading,
        knowledgeError,
        refreshKnowledge,
        activePlan,
        setActivePlan,
        planHistory,
        planLoading,
        planError,
        loadPlan,
        planProgress,
        progressLoading,
        progressError,
        refreshPlanProgress,
        updateActivityProgress,
        refreshAll,
        toasts,
        notify,
        dismissToast,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}
