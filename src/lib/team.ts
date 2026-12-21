/** Up to two initials for a team member with no photo: "Sam de la Cruz" -> "SC". */
export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words
  return picked.map((w) => [...w][0].toLocaleUpperCase('en')).join('')
}
