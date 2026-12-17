export const childTabs = ['overview', 'homework', 'requests'] as const
export const accountTabs = ['notices', 'notifications'] as const
export function portalTab(value: unknown) {
  return typeof value === 'string' && ([...childTabs,...accountTabs] as readonly string[]).includes(value) ? value as (typeof childTabs|typeof accountTabs)[number] : 'overview'
}
export function portalChild(value: unknown, ids: readonly number[]) {
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) return undefined
  const id=Number(value)
  return Number.isSafeInteger(id) && ids.includes(id) ? id : undefined
}
export function safePortalFilename(value:string) {
  return value.replace(/[\u0000-\u001f\u007f/\\<>:"|?*]/g,'_').replace(/^\.+/,'').trim().slice(0,140) || 'school-document'
}
export function fileProblem(file: Pick<File,'size'|'type'>|undefined) {
  if (!file) return 'Choose a file first.'
  if (!['application/pdf','image/jpeg','image/png'].includes(file.type)) return 'Choose a PDF, JPEG, or PNG.'
  if (file.size<1 || file.size>5*1024*1024) return 'Choose a non-empty file no larger than 5 MiB.'
  return ''
}
