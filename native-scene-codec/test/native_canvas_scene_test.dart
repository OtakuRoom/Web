import '../lib/native_canvas_scene.dart';

void main() {
  final layers = [
    {
      'runtimeType': 'material',
      'index': 8,
      'layerConfig': {'type': 'image'},
    },
    {
      'runtimeType': 'image',
      'index': 1,
      'textureIndexes': [2, 3],
      'layerConfig': {
        'type': 'image',
        'enableGizmo': true,
        'transform': {
          'position': {'x': 7, 'y': 9},
        },
        'texture': {'id': 'stale'},
      },
    },
    {
      'runtimeType': 'particle',
      'index': 2,
      'textureIndexes': [2, 3],
      'layerConfig': {
        'type': 'particle',
        'moveBehavior': {'type': 'accel'},
        'textureBehavior': {'type': 'ordered', 'textures': []},
      },
    },
  ];
  final read = <int>[];
  Map<String, Object> build() => buildNativeCanvas(
    layers: layers,
    albumTextures: [
      for (final id in [2, 3])
        {
          'index': id,
          'image': {'width': 2, 'height': 2, 'bytesId': id},
        },
    ],
    width: 16,
    height: 12,
    readImage: (image) {
      read.add(image['bytesId'] as int);
      return {'bytes': 'AQ=='};
    },
  );
  final canvas = build();
  final config = canvas['config'] as Map;
  final mapped = config['layers'] as List;
  final textures = canvas['textures'] as List;
  void check(bool value, String detail) {
    if (!value) throw StateError(detail);
  }

  check(
    mapped.map((layer) => layer['id']).join(',') == '0,1,2',
    'Layer order and background ID',
  );
  check(
    mapped.every((layer) => layer['enableGizmo'] == false),
    'Read-only rendering',
  );
  check(
    mapped[1]['texture']['id'] == 'texture-2',
    'Image uses only its first texture',
  );
  check(
    mapped[1]['transform']['position']['x'] == 7,
    'Native transform retained',
  );
  check(
    mapped[2]['textureBehavior']['textures'].length == 2,
    'Particle uses both textures',
  );
  check(
    textures.length == 3 && read.join(',') == '2,3',
    'Texture preparation is shared',
  );
  (layers[2]['layerConfig'] as Map)['moveBehavior'] = {
    'type': 'path',
    'pathX': 't',
  };
  final pathConfig = (build()['config'] as Map)['layers'] as List;
  check(
    pathConfig[2]['moveBehavior']['pathX'] == 't',
    'Native path retained for shared parser',
  );
  final particle = layers[2];
  particle['textureIndexes'] = [-1, -2, -3];
  final beforeBuiltin = read.length;
  final builtinTextures = build()['textures'] as List;
  final builtins = builtinTextures
      .where((entry) => entry['builtinIndex'] != null)
      .toList();
  check(
    builtins.map((entry) => entry['width']).join(',') == '44,100,128',
    'Original native built-in sizes',
  );
  check(
    read.length == beforeBuiltin + 1,
    'Built-ins never read scene texture data',
  );
  particle['textureIndexes'] = [-4];
  try {
    build();
    throw StateError('Unknown built-in texture accepted.');
  } on UnsupportedError {
    particle['textureIndexes'] = [2, 3];
  }
  (layers[2]['layerConfig'] as Map)['moveBehavior'] = {'type': 'unsupported'};
  try {
    build();
  } on UnsupportedError {
    return;
  }
  throw StateError('Unknown movement was accepted.');
}
