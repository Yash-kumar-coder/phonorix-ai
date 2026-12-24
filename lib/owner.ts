// Owner accounts keep the full dashboard during the pre-registration
// (waitlist) phase. Everyone else sees only the waitlist page.
// Keep this list in sync with the owner emails in the waitlist migration.
export const ownerEmails = [
  "yashkumar62011@gmail.com",
  "veerankahanii@gmail.com",
  "madneshwarlogistics@gmail.com",
];

export function isOwner(email?: string | null) {
  return !!email && ownerEmails.includes(email.trim().toLowerCase());
}
