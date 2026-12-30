/** Whether a menu link leads to the open page or one below it. `home` links only match exactly. */
export function isActiveLink(pathname: string, href: string, home: string): boolean {
  if (pathname === href) return true;
  return href !== home && pathname.startsWith(`${href}/`);
}
