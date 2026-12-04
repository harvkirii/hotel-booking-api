export function formatZodIssues(error, root = 'body') {
  return error.issues.map(({ path, message }) => ({
    field: path.join('.') || root,
    message,
  }));
}
