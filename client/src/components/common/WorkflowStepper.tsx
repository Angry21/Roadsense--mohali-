export type WorkflowStepId = 'photo' | 'analysis' | 'location' | 'review' | 'submit';

interface WorkflowStepperProps {
  currentStep: WorkflowStepId;
}

const STEPS: { id: WorkflowStepId; number: number; label: string; path?: string }[] = [
  { id: 'photo', number: 1, label: 'Photo', path: '/capture' },
  { id: 'analysis', number: 2, label: 'AI Analysis', path: '/analysis' },
  { id: 'location', number: 3, label: 'Location', path: '/location' },
  { id: 'review', number: 4, label: 'Review', path: '/complaint' },
  { id: 'submit', number: 5, label: 'Submit', path: '/handoff' },
];

const STEP_ORDER: Record<WorkflowStepId, number> = {
  photo: 1,
  analysis: 2,
  location: 3,
  review: 4,
  submit: 5,
};

export function WorkflowStepper({ currentStep }: WorkflowStepperProps) {
  const currentStepNum = STEP_ORDER[currentStep] || 1;

  return (
    <nav
      aria-label="Report progress"
      className="bg-white border border-slate-200 rounded-xl px-4 py-3 mb-6 shadow-xs overflow-x-auto"
    >
      <ol className="flex items-center justify-between min-w-[340px] sm:min-w-0">
        {STEPS.map((step, idx) => {
          const isCurrent = step.id === currentStep;
          const isCompleted = step.number < currentStepNum;
          const isLast = idx === STEPS.length - 1;

          return (
            <li key={step.id} className={`flex items-center ${!isLast ? 'flex-1' : ''}`}>
              <div className="flex items-center gap-2 group">
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                    isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                        ? 'bg-blue-600 text-white ring-4 ring-blue-100 font-extrabold'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                  }`}
                  aria-current={isCurrent ? 'step' : undefined}
                >
                  {isCompleted ? '✓' : step.number}
                </span>
                <span
                  className={`text-xs font-semibold whitespace-nowrap hidden sm:inline ${
                    isCurrent
                      ? 'text-blue-900 font-bold'
                      : isCompleted
                        ? 'text-slate-800'
                        : 'text-slate-400'
                  }`}
                >
                  {step.label}
                </span>
              </div>

              {!isLast && (
                <div
                  className={`flex-1 h-0.5 mx-2 sm:mx-3 transition-colors ${
                    isCompleted ? 'bg-emerald-500' : 'bg-slate-200'
                  }`}
                  aria-hidden="true"
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
