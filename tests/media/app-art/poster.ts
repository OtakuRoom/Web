// Original miniature travel posters. Draw only the requested icon, cover, thumbnail or reader image.
const palettes = [
  ['#3595c4', '#b7e5dc', '#16788e', '#143d56', '#ff6246'],
  ['#ed7358', '#ffd88b', '#ca5742', '#542739', '#f48644'],
  ['#171847', '#8167b2', '#504282', '#161c45', '#f88e95'],
  ['#77b59b', '#ffe8ad', '#458779', '#164158', '#f86e55'],
  ['#ff9863', '#ffdf94', '#df6545', '#55263c', '#c53b44'],
  ['#6dcbd0', '#fef3cc', '#208985', '#134854', '#e65749'],
  ['#254b85', '#d98ab3', '#5b5095', '#1b2252', '#f7a154'],
  ['#e78296', '#ffe1bf', '#b54a6c', '#582e53', '#ff785b'],
  ['#617ac0', '#ffd4aa', '#535ca5', '#1b315e', '#f5543a'],
]

export function illustration({ seed, width, height }: { seed: number; width: number; height: number }, icon = false) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d')!
  const [sky, haze, hills, ink, red] = palettes[(seed + Math.floor(seed / 9) * 2) % palettes.length]
  const light = '#fff4d7'
  const scale = Math.min(width, height) / 240
  c.setTransform(scale, 0, 0, scale, width / 2 - 120 * scale, height / 2 - 120 * scale)
  function path(color: string, commands: string) {
    c.fillStyle = color
    c.fill(new Path2D(commands))
  }
  function dot(color: string, x: number, y: number, w: number, h = w, angle = 0) {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(x, y, w, h, angle, 0, 2 * Math.PI)
    c.fill()
  }
  function rect(color: string, x: number, y: number, w: number, h: number) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  let value = seed + 71
  const random = () => (value = value * 16807 % 2147483647) / 2147483647
  const gradient = c.createLinearGradient(0, -40, 0, 165)
  gradient.addColorStop(0, sky)
  gradient.addColorStop(1, haze)
  c.fillStyle = gradient
  c.fillRect(-160, -160, 560, 560)
  const subject = icon ? [0, 1, 2, 8, 4, 5, 3, 7, 6][seed] : [0, 6, 2, 3, 0, 5, 8, 4, 1, 7, 6, 5][seed % 12]
  if (subject === 2 || subject === 8) {
    for (let i = 0; i < 110; ++i) dot(light, random() * 420 - 90, random() * 215 - 80, random() * 1.3)
    path(light, 'M42 68l7 -2 3 -10 2 10 8 2 -8 2 -2 10 -3 -10z M180 20l4 13 12 4 -12 3 -4 13 -3 -13 -13 -3 13 -4z')
  } else {
    dot(light, seed % 2 ? 69 : 167, 78, 43)
    for (let i = 0; i < 5; ++i) dot('#fff8e9a8', random() * 380 - 70, 20 + random() * 100, 25 + random() * 56, 2)
    path(ink, 'M41 56q9 -3 15 4q4 -10 18 -10q-13 4 -17 15q-6 -8 -16 -9 M22 75q7 -4 12 1q5 -8 13 -7q-10 3 -12 11q-7 -6 -13 -5')
  }
  path(hills, 'M-160 186L-34 86L74 158L119 119L161 156L225 87L400 207V400H-160Z')
  path(ink, 'M-160 144Q-21 105 87 176Q155 142 197 161Q299 111 400 144V400H-160Z')
  if (subject === 0 || subject === 3) {
    rect(hills, -150, 167, 520, 255)
    for (let i = 0; i < 68; i++) dot('#fffbdf82', random() * 400 - 80, 169 + 136 * random(), random() * 20, 1)
  }
  switch (subject) {
    case 0: // Coastal beacon
      path(ink, 'M5 208L34 185L90 169L112 177L139 162L183 189L192 204Z')
      path(light, 'M93 183L107 75H132L147 183Z')
      path(red, 'M105 89H134L137 112H102Z M99 136H140L143 160H96Z')
      path('#56264533', 'M121 75H132L147 183H126Z')
      rect(ink, 101, 53, 37, 24)
      rect('#ffdc66', 107, 56, 25, 15)
      rect(ink, 96, 73, 47, 6)
      path(red, 'M95 53L120 33L145 53Z')
      rect(ink, 115, 166, 11, 17)
      break
    case 1: // Calico
      path(light, 'M39 125Q37 42 52 40L94 74Q116 70 145 73L189 34Q203 46 199 123C237 220 8 227 39 125')
      path(ink, 'M39 125Q37 42 52 40L94 74Q83 106 39 125 M142 73L189 34Q203 46 199 123Q155 108 142 73')
      for (const x of [79, 157]) {
        dot(ink, x, 127, 7, 10)
        dot(light, x + 2, 123, 2.4)
        dot('#fba180', x, 145, 11, 5)
      }
      path(ink, 'M110 137Q118 132 126 137L118 144Z M94 150Q107 156 118 142Q129 156 142 150Q132 162 118 148Q106 162 94 150')
      path(red, 'M69 184Q119 197 168 184L152 201L89 202Z')
      dot('#ffca43', 118, 201, 12)
      break
    case 2: // Observatory
      dot(light, 112, 114, 50)
      path(hills, 'M112 64Q162 66 162 114H116Z')
      rect(ink, 54, 113, 117, 63)
      rect(light, 61, 122, 100, 46)
      for (let i = 0; i < 5; i++) rect(ink, 69 + 19 * i, 133, 9, 24)
      path(ink, 'M104 80L162 50L170 66L118 99Z M155 49L165 43L180 69L169 74Z')
      break
    case 3: // Breaching whale
      path(ink, 'M33 149C40 64 118 108 166 117Q186 115 169 74Q182 67 193 89Q208 69 226 74Q219 98 201 102C189 202 61 217 33 149')
      path(light, 'M33 149Q101 187 167 149Q93 225 33 149')
      dot(light, 71, 135, 5)
      path(ink, 'M102 139Q133 141 136 182Q113 173 102 139')
      path(light, 'M93 95Q74 61 52 67Q74 44 93 95M98 92Q123 40 139 69Q120 60 98 92')
      break
    case 4: // Cabin
      path(light, 'M57 111L107 62L166 117V186H57Z')
      rect(hills, 146, 115, 51, 71)
      rect(ink, 74, 130, 23, 56)
      rect('#ffb853', 109, 123, 25, 26)
      rect(red, 162, 62, 15, 44)
      path(red, 'M37 119L105 48H156L216 119H145L103 72L56 119Z')
      dot(light, 173, 49, 7)
      dot(light, 183, 34, 10)
      break
    case 5: // Alpine valley
      path(hills, 'M-40 226L124 37L248 205Z')
      path(ink, 'M124 37L107 199L256 210Z')
      path(light, 'M54 118L124 37L195 133L138 89L124 105L108 84L94 106L91 93Z')
      for (let i = 0; i < 22; i++) {
        const x = random() * 270 - 12
        const h = random() * 58 + 18
        path(ink, 'M' + x + ' ' + (189 - h) + 'l-16 ' + h + 'h32Z')
      }
      break
    case 6: // Railway
      rect(ink, -100, 175, 480, 16)
      rect(red, 31, 99, 178, 75)
      rect(light, 27, 94, 186, 9)
      rect(light, 31, 145, 178, 8)
      for (let i = 0; i < 5; i++) rect(ink, 39 + 35 * i, 110, 22, 27)
      for (const x of [55, 184]) dot(ink, x, 171, 10)
      path(ink, 'M77 94L103 69H165L166 73H106L86 94Z M-160 65H400V69H-160Z')
      break
    case 7: // Camellia
      path(ink, 'M126 220Q40 219 33 130Q137 130 126 220 M124 216Q192 215 221 138Q132 138 124 216')
      for (let i = 0; i < 8; i++) dot(light, 119 + 43 * Math.sin(i * Math.PI / 4), 98 + 43 * Math.cos(i * Math.PI / 4), 26)
      dot('#ffa528', 119, 98, 29)
      for (let i = 0; i < 18; i++) dot('#ffdd78', 104 + random() * 31, 83 + random() * 31, 3)
      break
    case 8: // Balloon
      path(red, 'M102 152C-51 -6 288 -13 137 152Z')
      path(light, 'M111 152C44 -14 194 -13 128 152Z')
      path(ink, 'M99 151H140V157H99Z M103 166H136L131 186H108Z')
  }
  // A little paper grain keeps flat patches readable at both icon and reader sizes.
  for (let i = 0; i < 2100; ++i) rect('#fffaca24', random() * 420 - 90, random() * 360 - 60, 1.4, .85)
  return canvas.toDataURL('image/jpeg', .9).split(',')[1]
}
