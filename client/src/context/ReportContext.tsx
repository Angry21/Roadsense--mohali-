/**
 * Report Context and State Management.
 *
 * Enforces the formal report state machine:
 * created -> image_ready -> location_ready (or unrouted)
 *
 * INVARIANTS:
 * - Session object URLs are properly created and revoked to prevent memory leaks.
 * - The original File reference is preserved uncropped and unmodified.
 * - Back navigation preserves the draft state (Part 9).
 * - Location is preserved unless the user explicitly resets/starts a new report.
 */

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  type ReactNode,
} from 'react';
import type {
  ReportDraft,
  ImageEvidence,
  LocationEvidence,
  RoadAnalysis,
  AnalysisMeta,
  RouteResult,
  DuplicateCheckResult,
  ComplaintDraft,
  SubmissionData,
  ReportStatus,
} from '@roadsense/shared';
import { transitionReport, canTransition } from '@roadsense/shared';

export interface ReportContextValue {
  draft: ReportDraft;
  imageFile: File | null;
  previewUrl: string | null;
  setImage: (file: File, evidence: ImageEvidence, initialLocation?: LocationEvidence | null) => void;
  removeImage: () => void;
  setLocation: (location: LocationEvidence) => void;
  continueUnrouted: () => void;
  startAnalysis: () => void;
  setAnalysis: (analysis: RoadAnalysis, meta: AnalysisMeta, imageId?: string) => void;
  markAnalysisFailed: () => void;
  startRouting: () => void;
  setRouting: (result: RouteResult) => void;
  setDuplicate: (result: DuplicateCheckResult) => void;
  setPersistedReportId: (reportId: string) => void;
  setComplaint: (complaint: ComplaintDraft) => void;
  setSubmission: (submission: Partial<SubmissionData>, nextStatus?: ReportStatus) => void;
  setStatus: (nextStatus: ReportStatus) => void;
  resetReport: () => void;
}

const ReportContext = createContext<ReportContextValue | null>(null);

function createInitialDraft(): ReportDraft {
  const now = new Date().toISOString();
  return {
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `draft-${Date.now()}`,
    image: null,
    location: null,
    analysis: null,
    analysisMeta: null,
    routing: null,
    duplicate: null,
    complaint: null,
    submission: null,
    status: 'created',
    createdAt: now,
    updatedAt: now,
  };
}

export function ReportProvider({
  children,
  initialDraft,
  initialImageFile,
  initialPreviewUrl,
}: {
  children: ReactNode;
  initialDraft?: Partial<ReportDraft>;
  initialImageFile?: File | null;
  initialPreviewUrl?: string | null;
}) {
  const [draft, setDraft] = useState<ReportDraft>(() => ({
    ...createInitialDraft(),
    ...initialDraft,
  }));
  const [imageFile, setImageFile] = useState<File | null>(initialImageFile ?? null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(initialPreviewUrl ?? null);

  const previewUrlRef = useRef<string | null>(null);
  previewUrlRef.current = previewUrl;

  // Cleanup object URL on unmount
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const setImage = useCallback(
    (file: File, evidence: ImageEvidence, initialLocation?: LocationEvidence | null) => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }

      const nextUrl = URL.createObjectURL(file);
      setImageFile(file);
      setPreviewUrl(nextUrl);

      setDraft(() => {
        // Replacing the photo starts a fresh pipeline from image_ready so stale
        // analysis, routing, duplicate, complaint, and report IDs from any prior
        // photo are never carried over to the new evidence image.
        const freshBase = createInitialDraft();
        const resolvedLocation = initialLocation !== undefined ? initialLocation : null;
        let updated: ReportDraft = {
          ...freshBase,
          image: evidence,
          location: resolvedLocation,
          status: 'image_ready',
          updatedAt: new Date().toISOString(),
        };

        if (resolvedLocation) {
          // Safe second transition: image_ready -> location_ready
          updated = transitionReport(updated, 'location_ready');
        }

        return updated;
      });
    },
    []
  );

  const removeImage = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    setImageFile(null);
    setPreviewUrl(null);

    setDraft(createInitialDraft());
  }, []);

  const setLocation = useCallback((location: LocationEvidence) => {
    setDraft((prev) => {
      const updated = {
        ...prev,
        location,
      };
      if (canTransition(prev.status, 'location_ready')) {
        return transitionReport(updated, 'location_ready');
      }
      return {
        ...updated,
        status: 'location_ready',
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const continueUnrouted = useCallback(() => {
    setDraft((prev) => {
      const updated = {
        ...prev,
        location: null, // explicit null location
      };
      if (canTransition(prev.status, 'unrouted')) {
        return transitionReport(updated, 'unrouted');
      }
      return {
        ...updated,
        status: 'unrouted',
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const startAnalysis = useCallback(() => {
    setDraft((prev) => {
      if (canTransition(prev.status, 'analysing')) {
        return transitionReport(prev, 'analysing');
      }
      return prev;
    });
  }, []);

  const setAnalysis = useCallback((analysis: RoadAnalysis, meta: AnalysisMeta, imageId?: string) => {
    setDraft((prev) => {
      const updated = {
        ...prev,
        analysis,
        analysisMeta: meta,
        image: prev.image
          ? {
              ...prev.image,
              imageId: imageId || prev.image.imageId,
            }
          : null,
      };
      if (canTransition(prev.status, 'analysed')) {
        return transitionReport(updated, 'analysed');
      }
      return {
        ...updated,
        status: 'analysed',
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const markAnalysisFailed = useCallback(() => {
    setDraft((prev) => {
      if (canTransition(prev.status, 'needs_review')) {
        return transitionReport(prev, 'needs_review');
      }
      return prev;
    });
  }, []);

  const startRouting = useCallback(() => {
    setDraft((prev) => {
      if (canTransition(prev.status, 'routing')) {
        return transitionReport(prev, 'routing');
      }
      return prev;
    });
  }, []);

  const setRouting = useCallback((result: RouteResult) => {
    setDraft((prev) => {
      const nextStatus = result.status === 'routed' ? 'routed' : 'unrouted';
      const updated = {
        ...prev,
        routing: result,
      };
      if (canTransition(prev.status, nextStatus)) {
        return transitionReport(updated, nextStatus);
      }
      return {
        ...updated,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const setDuplicate = useCallback((result: DuplicateCheckResult) => {
    setDraft((prev) => {
      const nextStatus = result.isPossibleDuplicate ? 'duplicate' : 'complaint_ready';
      const updated = {
        ...prev,
        duplicate: result,
      };
      if (canTransition(prev.status, nextStatus)) {
        return transitionReport(updated, nextStatus);
      }
      return {
        ...updated,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const setPersistedReportId = useCallback((reportId: string) => {
    setDraft((prev) => ({
      ...prev,
      reportId,
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const setComplaint = useCallback((complaint: ComplaintDraft) => {
    setDraft((prev) => ({
      ...prev,
      complaint,
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const setSubmission = useCallback((submissionUpdate: Partial<SubmissionData>, nextStatus?: ReportStatus) => {
    setDraft((prev) => {
      const mergedSubmission: SubmissionData = {
        channelType: submissionUpdate.channelType || prev.submission?.channelType || 'other',
        handoffOpenedAt: submissionUpdate.handoffOpenedAt !== undefined ? submissionUpdate.handoffOpenedAt : prev.submission?.handoffOpenedAt,
        submittedAt: submissionUpdate.submittedAt !== undefined ? submissionUpdate.submittedAt : prev.submission?.submittedAt,
        submissionMethod: submissionUpdate.submissionMethod !== undefined ? submissionUpdate.submissionMethod : prev.submission?.submissionMethod,
        submissionConfirmedByUser: submissionUpdate.submissionConfirmedByUser !== undefined ? submissionUpdate.submissionConfirmedByUser : prev.submission?.submissionConfirmedByUser,
        referenceId: submissionUpdate.referenceId !== undefined ? submissionUpdate.referenceId : prev.submission?.referenceId,
        referenceRecordedAt: submissionUpdate.referenceRecordedAt !== undefined ? submissionUpdate.referenceRecordedAt : prev.submission?.referenceRecordedAt,
      };

      const updated = {
        ...prev,
        submission: mergedSubmission,
      };

      if (nextStatus && canTransition(prev.status, nextStatus)) {
        return transitionReport(updated, nextStatus);
      } else if (nextStatus) {
        return {
          ...updated,
          status: nextStatus,
          updatedAt: new Date().toISOString(),
        };
      }
      return {
        ...updated,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const setStatus = useCallback((nextStatus: ReportStatus) => {
    setDraft((prev) => {
      if (canTransition(prev.status, nextStatus)) {
        return transitionReport(prev, nextStatus);
      }
      return {
        ...prev,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const resetReport = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    setImageFile(null);
    setPreviewUrl(null);
    setDraft(createInitialDraft());
  }, []);

  const value: ReportContextValue = {
    draft,
    imageFile,
    previewUrl,
    setImage,
    removeImage,
    setLocation,
    continueUnrouted,
    startAnalysis,
    setAnalysis,
    markAnalysisFailed,
    startRouting,
    setRouting,
    setDuplicate,
    setPersistedReportId,
    setComplaint,
    setSubmission,
    setStatus,
    resetReport,
  };

  return <ReportContext.Provider value={value}>{children}</ReportContext.Provider>;
}

export function useReport(): ReportContextValue {
  const context = useContext(ReportContext);
  if (!context) {
    throw new Error('useReport must be used within a ReportProvider');
  }
  return context;
}
