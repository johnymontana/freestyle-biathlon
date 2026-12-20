// The finish flow's results board and awards as HTML (#186), apart from finale.js so tests can
// read them without its stylesheet.

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';')

// The board as HTML: place, rider, time or status, gap, misses and best trick, from boardRows().
// settled: the field has finished or run out of time, so a rider still out is a DNF.
export function boardTable(rows, settled, time) {
  const body = rows
    .map((r) => {
      const run = r.finished ? time(r.time) : settled ? 'DNF' : 'Racing'
      const gap =
        r.points != null
          ? r.place === 1
            ? 'Winner'
            : '−' + r.points.toLocaleString('en-US') + ' pts'
          : r.behind == null
            ? ''
            : r.place === 1
              ? 'Winner'
              : '+' + r.behind.toFixed(2) + ' s'
      const swatch = r.colour ? '<i style="background:' + r.colour + '"></i>' : ''
      return (
        '<tr' +
        (r.player ? ' class="you"' : '') +
        '><td>' +
        r.place +
        '</td><td>' +
        swatch +
        escape(r.name) +
        '</td><td>' +
        run +
        '</td><td>' +
        gap +
        '</td><td>' +
        r.misses +
        '</td><td>' +
        (r.bestTrick ? r.bestTrick.toLocaleString('en-US') : '–') +
        '</td></tr>'
      )
    })
    .join('')
  return (
    '<table><thead><tr><th>#</th><th>Rider</th><th>Time</th><th>Gap</th><th>Misses</th>' +
    '<th>Best trick</th></tr></thead><tbody>' +
    body +
    '</tbody></table>'
  )
}

export function awardsHtml(list) {
  if (!list.length) return ''
  return (
    '<ul class="awards">' +
    list
      .map(
        (a) =>
          '<li' +
          (a.player ? ' class="you"' : '') +
          '><small>' +
          a.title +
          '</small><b>' +
          escape(a.name) +
          '</b><span>' +
          a.text +
          '</span></li>',
      )
      .join('') +
    '</ul>'
  )
}
