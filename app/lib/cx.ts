/**
 * cx — tiny classname combiner shared across components and pages.
 *
 * Filters out falsy values (false / null / undefined / "") and joins the
 * remaining class strings with a single space. Previously duplicated inline in
 * several components/pages; kept here as the single source of truth.
 */
export function cx(
  ...classes: Array<string | false | null | undefined>
): string {
  return classes.filter(Boolean).join(" ");
}
