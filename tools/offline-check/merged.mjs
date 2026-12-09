// Reading x4-modkit core's merged view (mergedFile's nodes), shared by the roster comparison and
// the load-error lints.

// An element's attribute value, or null if it has none (or there is no element)
export const attribute = (element, name) => element?.attributes.find(([key]) => key === name)?.[1] ?? null;
