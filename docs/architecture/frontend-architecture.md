# Frontend Architecture

## Surfaces

- Marketing pages
- Tenant storefront
- Business dashboard
- POS workspace
- Platform administration
- Partner portal

## Reusable Areas

`components/ui/` contains primitives for forms, dialogs, tables, navigation,
feedback, and display. Feature folders contain domain-specific components.

## Improvement Areas

- Split 1,000+ line pages and components.
- Separate URL/filter state from domain components.
- Consolidate API and abort/retry behavior.
- Add route loading and error boundaries.
- Move rich dependencies behind dynamic imports.
- Preserve existing design-system conventions.

## Component Rules

- Clear responsibility
- Configurable props
- No feature-specific values in shared components
- Responsive and accessible behavior
- Independent from page-specific state where practical
- Documented usage and backward compatibility
