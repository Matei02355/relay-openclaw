// The geometry comes from the same extract as the road graph. Convert the
// JSON to reusable vector paths once. All subsequent views stay local.
let loading
export function loadMap() {
  loading ??= fetch('/portland.json.gz').then(async (response) => {
    if (!response.ok) throw new Error('Unable to load street map')
    const data = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()
    const result = {}
    for (const [key, items] of Object.entries(data)) {
      if (key === 'source') continue
      const area = ['park', 'campus', 'industrial', 'water'].includes(key)
      // Cache groups of features with similar bounds to cull offscreen paths.
      const bins = new Map()
      for (const path of items) {
        const rings = area ? path : [path]
        let x1 = Infinity,
          y1 = Infinity,
          x2 = -Infinity,
          y2 = -Infinity
        for (const row of rings)
          for (let k = 0; k < row.length; k += 2) {
            x1 = Math.min(x1, row[k])
            y1 = Math.min(y1, row[k + 1])
            x2 = Math.max(x2, row[k])
            y2 = Math.max(y2, row[k + 1])
          }
        const idx = Math.floor(x1 / 650) + ',' + Math.floor(y1 / 650)
        if (!bins.has(idx)) bins.set(idx, { path: new Path2D(), x1, y1, x2, y2 })
        const g = bins.get(idx)
        g.x1 = Math.min(g.x1, x1)
        g.x2 = Math.max(g.x2, x2)
        g.y1 = Math.min(g.y1, y1)
        g.y2 = Math.max(g.y2, y2)
        for (const row of rings) {
          g.path.moveTo(row[0], row[1])
          for (let k = 2; k < row.length; k += 2) g.path.lineTo(row[k], row[k + 1])
          if (area) g.path.closePath()
        }
      }
      result[key] = Array.from(bins.values())
    }
    return result
  })
  return loading
}
const labels = [
  [-2900, -3920, 'OVERLOOK'],
  [-1100, -3620, 'BOISE'],
  [820, -3490, 'SABIN'],
  [3250, -3180, 'ALAMEDA'],
  [-2950, -1185, 'NORTHWEST'],
  [-1780, -970, 'PEARL\nDISTRICT'],
  [-1400, -405, 'OLD TOWN', 1.45],
  [445, -1110, 'LLOYD\nDISTRICT'],
  [1060, -1740, 'IRVINGTON'],
  [-17, -2760, 'ELIOT', 1.28],
  [2530, -1650, 'GRANT PARK', 1.1],
  [3550, -1300, 'HOLLYWOOD'],
  [5220, -1850, 'ROSE CITY PARK'],
  [-4100, 220, 'HILLSIDE'],
  [-2890, -180, 'NOB HILL', 1.25],
  [-2480, 485, 'GOOSE HOLLOW'],
  [-1650, 750, 'DOWNTOWN'],
  [-1240, 1850, 'SOUTH\nPORTLAND', 1.1],
  [-2630, 2220, 'SOUTHWEST\nHILLS'],
  [-3640, 1390, 'Washington Park', 0.85, 'park'],
  [1050, 930, 'BUCKMAN'],
  [2470, 130, 'LAURELHURST'],
  [2470, 865, 'SUNNYSIDE'],
  [1860, 1960, 'HOSFORD-\nABERNETHY', 1.25],
  [3220, 2200, 'RICHMOND'],
  [420, 2770, 'BROOKLYN'],
  [4550, 700, 'MOUNT TABOR'],
  [2900, 3410, 'CRESTON-KENILWORTH'],
  [-4590, -2250, 'Forest Park', 0.85, 'park'],
  [-5100, 2510, 'SYLVAN'],
  [5600, 2500, 'SOUTH TABOR'],
  [-742, 1340, 'Willamette River', 0.75, 'water', -1.32],
  [-1730, -1590, 'Willamette River', 1.25, 'water', 0.72],
  [2680, 408, 'Laurelhurst Park', 1.7, 'park'],
  [-2200, 1270, 'Portland State\nUniversity', 1.7],
  [1270, -730, 'SULLIVAN’S GULCH', 1.55],
  [4790, -620, 'NORTH TABOR', 1.1],
  [-130, -4050, 'HUMBOLDT'],
  [1050, -4700, 'VERNON'],
  [-2170, 3720, 'HOMESTEAD'],
  [-755, -2250, '5', 0.84, 'shield'],
  [1780, -740, '84', 0.78, 'shield'],
  [-2500, 925, '405', 0.8, 'shield'],
  [-123, 2080, '5', 0.82, 'shield'],
  [-2920, -2070, '405', 1.25, 'shield'],
  [4600, -996, '84', 1.1, 'shield'],
]
const streets = [
  [-740, -3010, 'N Williams Ave', -1.57],
  [985, -2700, 'NE Fremont St', 0],
  [1824, -1400, 'NE Broadway', 0],
  [746, -195, 'NE Sandy Blvd', -0.57],
  [-2900, -345, 'NW Lovejoy St', 0],
  [-2280, 1696, 'SW Broadway', 1.02],
  [1460, 12, 'E Burnside St', 0],
  [2200, 1247, 'SE Hawthorne Blvd', 0],
  [3320, 1800, 'SE César E Chávez Blvd', -1.57],
  [-3630, 1647, 'US 26', -0.07],
  [1560, 2890, 'SE Powell Blvd', -0.04],
  [-1000, -2420, 'N Interstate Ave', -1.57],
  [471, 1960, 'SE 11th Ave', 1.57],
  [3850, -340, 'NE Glisan St', 0],
  [825, -1810, 'NE 15th Ave', -1.57],
]
export function paint(canvas, map, { w, h, s, x, y, zoom }, layers) {
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
  }
  const ctx = canvas.getContext('2d')
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.fillStyle = '#f0f0eb'
  ctx.fillRect(0, 0, w, h)
  if (!map) return
  ctx.translate(x, y)
  ctx.scale(s, s)
  const weight = Math.max(0.72, Math.min(3, Math.pow(s / 0.115, 0.76)))
  function draw(key, color, width = 0) {
    ctx.fillStyle = ctx.strokeStyle = color
    if (width) ctx.lineWidth = (width * weight) / s
    for (const g of map[key]) {
      if (g.x2 * s + x < -10 || g.x1 * s + x > w + 10 || g.y2 * s + y < -10 || g.y1 * s + y > h + 10)
        continue
      if (width) ctx.stroke(g.path)
      else ctx.fill(g.path, 'evenodd')
    }
  }
  ctx.lineJoin = ctx.lineCap = 'round'
  draw('industrial', '#eaeae6')
  draw('campus', '#e5e9e9')
  draw('park', '#cce6ca')
  draw('water', '#add6f8')
  draw('street', '#ffffff', 1.5)
  draw('main', '#e3e3dc', 3.65)
  draw('main', '#fefefc', 2.9)
  draw('freeway', '#dadbd6', 5.4)
  draw('freeway', '#fffefa', 4.2)
  draw('bridge', '#dbdcd7', 4.25)
  draw('bridge', '#fffefa', 3.3)
  if (!layers.labels) return
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const [mx, my, txt, threshold = 0, type, angle = 0] of labels) {
    const px = x + s * mx,
      py = y + s * my
    if (zoom < threshold || px < -40 || px > w + 40 || py < 0 || py > h) continue
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(angle)
    if (type === 'shield') {
      ctx.globalAlpha = 0.83
      ctx.fillStyle = '#768fc0'
      ctx.lineWidth = 2
      ctx.strokeStyle = 'white'
      ctx.beginPath()
      ctx.roundRect(-11, -10, 22, 20, [5, 5, 11, 11])
      ctx.stroke()
      ctx.fill()
      ctx.fillStyle = '#e68d83'
      ctx.fillRect(-9, -9, 18, 3)
      ctx.font = 'bold 9px Arial'
      ctx.fillStyle = 'white'
      ctx.fillText(txt, 0, 1.4)
    } else {
      const lines = txt.split('\n'),
        size = Math.max(9, Math.min(14, 11 * (s / 0.11) ** 0.25))
      ctx.font =
        (type === 'water' ? 'italic 500 ' : type ? '550 ' : '600 ') +
        size +
        'px "Inter Variable", sans-serif'
      ctx.letterSpacing = type ? '0.3px' : '1.4px'
      ctx.fillStyle = type === 'park' ? '#69976e' : type === 'water' ? '#598ec2' : '#90969d'
      ctx.strokeStyle = type === 'park' ? '#e7f4e3b0' : type === 'water' ? '#b9defab0' : '#ffffffc0'
      ctx.lineWidth = 2.6
      lines.forEach((line, i) => {
        const dy = (i - (lines.length - 1) / 2) * (size + 3)
        ctx.strokeText(line, 0, dy)
        ctx.fillText(line, 0, dy)
      })
    }
    ctx.restore()
  }
  if (zoom > 1.17) {
    for (const [mx, my, txt, angle] of streets) {
      ctx.save()
      ctx.translate(x + s * mx, y + s * my)
      ctx.rotate(angle)
      ctx.font = '500 10px "Inter Variable", sans-serif'
      ctx.strokeStyle = '#ffffffed'
      ctx.lineWidth = 3
      ctx.fillStyle = '#929499'
      ctx.strokeText(txt, 0, 0)
      ctx.fillText(txt, 0, 0)
      ctx.restore()
    }
  }
}
