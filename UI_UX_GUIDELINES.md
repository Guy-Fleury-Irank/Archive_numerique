# UI/UX Guidelines for Diplomatic Archive App

## 1. Design System Foundation (MANDATORY)
- **Component Library**: Use `shadcn/ui` exclusively. Do not create custom buttons/inputs from scratch. Use the CLI (`npx shadcn@latest add [component]`).
- **Styling**: Tailwind CSS only. Use CSS variables for colors (defined in `globals.css`).
- **Typography**: Use `Inter` or `Geist` (Next.js default). Headings: bold, tracking-tight. Body: `text-sm` (14px) or `text-base` (16px), `leading-relaxed`.
- **Color Palette**: Professional & Serious. 
  - Primary: Deep Blue (e.g., `hsl(220, 70%, 50%)`) or Slate.
  - Background: White / Light Gray (`bg-slate-50`).
  - Text: Slate-900 for headings, Slate-600 for secondary text.
  - Accent: Emerald Green (only for success actions) or Amber (for warnings).
- **Shadows**: Use `shadow-sm` for cards. No heavy gradients.

## 2. Layout & Navigation (Inspired by Untitled UI & Enterprise SaaS)
- **Sidebar Navigation (Left)**:
  - Collapsible on desktop, drawer on mobile.
  - Items: Dashboard, Archives, Search, Trash, Settings (Admin only).
  - Use icons from `lucide-react`.
- **Header (Top)**:
  - Search bar (global) in the center.
  - User profile dropdown (right).
  - Breadcrumbs (left, below header).
- **Content Area**:
  - Max width: `max-w-7xl` with `mx-auto` and `px-4 sm:px-6 lg:px-8`.
  - Spacing: Generous whitespace. Use `gap-6` between cards.

## 3. Specific Screen Patterns (CRITICAL for User Experience)
### A. Dashboard (Overview)
- Top row: 4 KPI cards (Total Documents, Confidential, Pending Sync, Recent Uploads).
- Middle: Table of "Recent Activity" (last 5 uploads with user, timestamp, action).
- Bottom: Quick action button "Archive New Document" (prominent).

### B. Archive List (The Core Screen)
- **Layout**: Table view (not grid) by default. Diplomats need to see metadata clearly.
- **Columns**: Title, Date, Type (icon), Confidentiality (badge), Owner, Actions (dropdown: View, Download, Delete).
- **Search Bar**: Sticky at top. Filters: Date range, Type, Confidentiality (Dropdown).
- **Empty State**: Illustration + "No documents found. Try adjusting filters or upload a new document."

### C. Upload Modal (2-Click Rule)
- **Step 1**: Drag & Drop zone or "Select File" button.
- **Step 2**: Form appears with metadata fields (Title, Date, Folder, Confidentiality).
- **Button**: "Save to Archive" (Primary, Blue). Disabled until required fields filled.
- **Feedback**: Toast notification on success ("Document archived successfully"). On error, inline red text.

## 4. UX Rules (From Nielsen Norman & Gov.uk)
- **Feedback**: Every action (upload, delete, search) must show a loading spinner or toast.
- **Error Prevention**: Confirmation dialog for "Delete". Use `AlertDialog` from shadcn.
- **Accessibility**: 
  - All buttons must have `aria-label` if icon-only.
  - Focus rings (`focus-visible:ring-2`) on all interactive elements.
  - Color contrast ratio > 4.5:1.
- **Mobile**: Sidebar becomes a hamburger menu. Tables become cards (stacked).

## 5. Anti-Patterns (DO NOT DO)
- No "Glassmorphism" or overly trendy effects.
- No dark mode (for now).
- No auto-playing animations.
- No "Floating Action Buttons" (FAB) – use header buttons.