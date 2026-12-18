export const titleArt = ['bearhat', 'grinnell', 'wild-goose']

// Choose once per visit to the title, independently of the selected ski run.
export function nextTitleArt(current, random = Math.random) {
  const choices = titleArt.filter((name) => name !== current)
  return choices[Math.floor(random() * choices.length)]
}
