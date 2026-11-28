export const whereAnd = (...args: Array<string | null>) => {
  const conditions = args.filter((value) => value !== null).join(" AND ");
  return conditions.length ? "WHERE " + conditions : "";
};
