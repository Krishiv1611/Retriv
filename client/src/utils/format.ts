export function formatDate(date: string) {
  return new Date(date).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function isWebLink(fileName: string) {
  return /^https?:\/\//.test(fileName)
}

// https://www.example.com/page -> example.com/page
export function formatDocName(fileName: string) {
  return isWebLink(fileName)
    ? fileName.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
    : fileName
}
