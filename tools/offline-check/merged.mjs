// Reading x4-modkit core's merged view (mergedFile's nodes), for the roster comparison.

// An element's attribute value, or null if it has none (or there is no element)
export const attribute = (element, name) => element?.attributes.find(([key]) => key === name)?.[1] ?? null;
