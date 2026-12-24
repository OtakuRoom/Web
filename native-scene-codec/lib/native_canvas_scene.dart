// Map authorized native album textures to the original webview CanvasConfig.
// The shared Pixi renderer, not this adapter, owns placement and animation.
typedef ReadNativeImage = Map<String, Object> Function(
  Map<String, dynamic> image,
);

Map<String, Object> buildNativeCanvas({
  required List<dynamic> layers,
  required List<dynamic> albumTextures,
  required int width,
  required int height,
  required ReadNativeImage readImage,
}) {
  if (layers.length > 64 || albumTextures.length > 128) {
    throw StateError('Native canvas resource count exceeds limit.');
  }
  final configs = <Map<String, dynamic>>[];
  final textures = <String, Map<String, Object>>{};
  final usedLayerIds = <int>{};
  Map<String, Object> textureConfig(String id, int w, int h) => {
    'id': id,
    'size': {'width': w, 'height': h},
  };

  Map<String, Object> texture(int index) {
    // These are the native AlbumAsset's packaged pixel dimensions. The
    // canonical renderer bundle resolves their actual static image bytes.
    if (index < 0) {
      const builtinSizes = {-1: 44, -2: 100, -3: 128};
      final size = builtinSizes[index];
      if (size == null)
        throw UnsupportedError('Unknown native built-in texture.');
      final id = 'builtin-$index';
      textures.putIfAbsent(
        id,
        () => {'id': id, 'width': size, 'height': size, 'builtinIndex': index},
      );
      return textureConfig(id, size, size);
    }
    final image =
        albumTextures.singleWhere((value) => value['index'] == index)['image']
            as Map<String, dynamic>;
    final id = 'texture-$index';
    final w = image['width'] as int;
    final h = image['height'] as int;
    textures.putIfAbsent(
      id,
      () => {'id': id, 'width': w, 'height': h, ...readImage(image)},
    );
    return textureConfig(id, w, h);
  }

  for (final raw in layers) {
    final layer = raw as Map<String, dynamic>;
    final kind = layer['runtimeType'];
    final id = kind == 'material' ? 0 : layer['index'] as int;
    if (id < 0 || !usedLayerIds.add(id)) {
      throw StateError('Invalid or duplicate native canvas layer.');
    }
    final archived = layer['layerConfig'] as Map<String, dynamic>? ?? {};
    final config = <String, dynamic>{
      ...archived,
      'id': id,
      'enableGizmo': false,
    };
    if (kind == 'material') {
      if (archived['type'] != null && archived['type'] != 'image') {
        throw StateError('Invalid native background config.');
      }
      textures['background'] = {
        'id': 'background',
        'width': width,
        'height': height,
      };
      config
        ..['type'] = 'image'
        ..['isBackground'] = true
        ..['texture'] = textureConfig('background', width, height);
    } else if (kind == 'image') {
      if (archived['type'] != 'image')
        throw StateError('Invalid native image layer.');
      final indexes = (layer['textureIndexes'] as List<dynamic>? ?? [])
          .cast<int>();
      config
        ..['isBackground'] = false
        ..['texture'] = indexes.isEmpty ? null : texture(indexes.first);
    } else if (kind == 'particle') {
      if (archived['type'] != 'particle')
        throw StateError('Invalid native particle layer.');
      final behavior = archived['moveBehavior'] as Map<String, dynamic>? ?? {};
      // The shared renderer validates path mathematics; do not reinterpret it here.
      if (behavior['type'] != null &&
          !['accel', 'path'].contains(behavior['type'])) {
        throw UnsupportedError('Unsupported native particle movement.');
      }
      final maxParticles = archived['maxParticles'] ?? 10000;
      final frequency = archived['frequency'] ?? 0.1;
      if (maxParticles is! int ||
          maxParticles < 1 ||
          maxParticles > 10000 ||
          frequency is! num ||
          !frequency.isFinite ||
          frequency < 0.01) {
        throw StateError('Native particle config exceeds limit.');
      }
      final indexes = (layer['textureIndexes'] as List<dynamic>? ?? [])
          .cast<int>();
      if (indexes.length > 128)
        throw StateError('Too many native particle textures.');
      config['textureBehavior'] = {
        ...?archived['textureBehavior'] as Map<String, dynamic>?,
        'textures': indexes.map(texture).toList(),
      };
    } else {
      throw UnsupportedError('Unsupported native canvas layer.');
    }
    configs.add(config);
  }
  return {
    'config': {
      'configType': 'build',
      'canvasSize': {'width': width, 'height': height},
      'alignType': 'center',
      'enableGizmo': false,
      'layers': configs,
    },
    'textures': textures.values.toList(),
  };
}
