export const canAccessStudentInquiry = (user: any): boolean => {
  if (!user) return false;
  const role = (user.role || '').toUpperCase();
  const dept = (user.department || '').toLowerCase();
  const desig = (user.designation || '').toLowerCase();

  const isAdminOrManager = role === 'ADMIN' || role === 'MANAGER';
  const isSupportOrIT =
    dept.includes('support') ||
    dept.includes('it') ||
    desig.includes('support') ||
    desig.includes('it');

  return isAdminOrManager || isSupportOrIT;
};
