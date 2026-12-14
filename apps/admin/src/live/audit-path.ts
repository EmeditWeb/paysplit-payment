/** The activity log, one section or all, for one member or everyone. */
export const auditLogPath = (filter: { section?: string | undefined; member?: string | undefined }) => {
  const query = new URLSearchParams({ limit: "50" });
  if (filter.section) query.set("category", filter.section);
  if (filter.member) query.set("member", filter.member);
  return `audit-log?${query.toString()}`;
};
