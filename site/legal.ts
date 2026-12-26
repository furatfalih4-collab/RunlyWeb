/**
 * Who runs Runly. The policies print these details, and leave out any sentence
 * that needs one that is missing. Fill them in with your real, registered
 * details before launch. Never guess: people rely on them to reach you.
 */
export const operator: {
  /** The person or company behind Runly, as registered. */
  name: string | null;
  /** A postal address people can write to. */
  address: string | null;
  /** The country whose law applies, such as "the Netherlands". */
  country: string | null;
  /** An inbox someone reads. Requests under privacy law arrive here. */
  email: string | null;
} = {
  name: null,
  address: null,
  country: null,
  email: (import.meta.env.VITE_CONTACT_EMAIL as string | undefined) || null,
};

/** What is still missing, for the build to point out. */
export const missingDetails = () =>
  Object.entries(operator)
    .filter(([, value]) => !value)
    .map(([key]) => key);
