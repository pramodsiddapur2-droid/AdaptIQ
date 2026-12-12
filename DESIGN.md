# AdaptIQ interface system

## Product and mode

AdaptIQ is a single-learner workspace for turning technical PDFs and DOCX files into an ordered, time-aware learning plan. The interface is an operational tool: help learners see what is ready, what is next, and where their study time is going.

## Visual language

Use a soft-white workspace with deep-navy typography and muted-sage actions. Keep the existing application layout and technical identity while avoiding dark surfaces, extra accent colors, gradients, stock imagery, and invented account or workspace details.

| Token | Value | Use |
| --- | --- | --- |
| Surface | `#FAFBFC` | App canvas |
| Sidebar and cards | `#FFFFFF` | Navigation and primary work surfaces |
| Text | `#243447` | Primary readable content |
| Muted text | `#5B6C7B` | Supporting labels |
| Primary | `#83AFA3` | Main action, selection, graph links |
| Neutral | `#E9EEF1` | Borders, dividers, secondary states |

Use Inter for interface text and IBM Plex Mono only for compact values, identifiers, and technical readouts. Pair status with text or iconography; status surfaces use the shared neutral palette.

## Layout and components

- Keep the navigation rail persistent on desktop and make it a drawer on small screens.
- Use a compact, truthful utility bar for page context, search, backend state, refresh, and notices.
- Give each page a clear title and primary task; keep supporting data visually secondary.
- Use white cards with subtle neutral borders and soft shadows; use inset neutral areas for nested details rather than repeated card-on-card layers.
- Keep tables and graphs tied to actual API data; stack inspectors and tool panels below their main content on narrow screens.
- Keep controls keyboard-accessible with visible focus and minimum 44px targets for primary interactive controls.
- Use minimal, action-driven transitions and honor reduced-motion preferences.
- Label team, analytics, retention, and expert-review experiences as previews wherever they do not represent persisted multi-user data.

## Accuracy and behavior

- Describe the topic/scheduling engine as rule-based; do not imply an LLM is connected.
- Show API connection state from the backend status, not from document counts.
- Do not display fictional people, organizations, completion percentages, or progress values.
- Preserve existing route behavior, API contracts, validation, loading/error states, and persisted progress.
