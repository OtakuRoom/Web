// Native-format bridge, bundled by explicit isolated or production codec builds.
import 'dart:convert';
import 'dart:js_interop';
import 'dart:typed_data';

import 'package:hive_ce/src/binary/binary_reader_impl.dart';
import 'package:hive_ce/src/registry/type_registry_impl.dart';

import 'native_crypto_snapshot.dart';
import 'native_canvas_scene.dart';

@JS('decodeNativeTestScene')
external set decodeNativeTestScene(JSFunction value);

@JS('resolveNativeTestAttachment')
external set resolveNativeTestAttachment(JSFunction value);

const _maxActions = 128;
const _maxImageBytes = 16 * 1024 * 1024;
const _maxFrames = 4096;

/// Read only the requested frame through the original Hive CE implementation.
Uint8List? _findEntry(Uint8List data, Object key) {
  final registry = TypeRegistryImpl();
  final reader = BinaryReaderImpl(data, registry);
  Uint8List? result;
  int count = 0;
  while (reader.availableBytes != 0) {
    if (++count > _maxFrames)
      throw StateError('Scene box has too many frames.');
    final offset = reader.usedBytes;
    final header = reader.readFrame(lazy: true, frameOffset: offset);
    if (header == null) throw StateError('Invalid native scene frame.');
    if (header.key != key) continue;
    if (header.deleted) {
      result = null;
      continue;
    }
    if (header.length! > _maxImageBytes)
      throw StateError('Scene value exceeds limit.');
    final frameBytes = Uint8List.sublistView(
      data,
      offset,
      offset + header.length!,
    );
    final frame = BinaryReaderImpl(frameBytes, registry).readFrame();
    if (frame?.value is! Uint8List)
      throw StateError('Unsupported native scene value.');
    result = frame!.value as Uint8List;
  }
  return result;
}

Uint8List _entry(Uint8List data, Object key) =>
    _findEntry(data, key) ??
    (throw StateError('Native scene value is missing.'));

JSString _decode(JSUint8Array sharing, JSUint8Array material, JSString key) {
  try {
    return _decodeScene(sharing, material, key);
  } on UnsupportedError {
    // Dart exception prototypes do not survive the optimized JS bridge.
    return '{"codecFailure":"unsupported"}'.toJS;
  }
}

JSString _decodeScene(
  JSUint8Array sharing,
  JSUint8Array material,
  JSString approvedKey,
) {
  final descriptor = jsonDecode(
    decryptString(_entry(sharing.toDart, 'asset'), approvedKey.toDart),
  ) as Map<String, dynamic>;
  final layout = descriptor['layout'] ?? 'stack';
  if (![
    'stack',
    'tileLeft',
    'tileRight',
    'tileTop',
    'text',
    'video',
    'attachment',
  ].contains(layout)) {
    throw UnsupportedError(
      'Unsupported native scene layout in this reader.',
    );
  }
  final actions = descriptor['actions'] as List<dynamic>;
  final materials = descriptor['materials'] as List<dynamic>;
  if (actions.length > _maxActions || materials.length > _maxActions) {
    throw UnsupportedError('Unsupported native scene action count.');
  }
  final results = <Map<String, Object>>[];
  if (layout == 'text') {
    final background = materials.single['background'] as Map<String, dynamic>;
    final mime = background['mime'];
    if (background['runtimeType'] != 'text' ||
        !['text/plain', 'text/markdown', 'text/html'].contains(mime)) {
      throw UnsupportedError('Unsupported native text format.');
    }
    final bytes = _entry(material.toDart, background['bytesId'] as int);
    if (bytes.length > 2 * 1024 * 1024)
      throw StateError('Native text exceeds limit.');
    utf8.decode(bytes); // Reject malformed UTF-8 before display.
    return jsonEncode({
      'layout': layout,
      'actions': [
        {'id': 'text', 'bytes': base64Encode(bytes), 'mime': mime},
      ],
    }).toJS;
  }
  final attachment = layout == 'attachment' || layout == 'video';
  final seen = <int>{};
  var total = 0;
  final streams = <String, String?>{};
  void countBytes(int size) {
    total += size;
    if (total > _maxImageBytes)
      throw StateError('Native scene media exceeds limit.');
  }

  Map<String, Object> readImage(Map<String, dynamic> image) {
    final width = image['width'] as int;
    final height = image['height'] as int;
    if (width <= 0 || height <= 0 || width * height > 64 * 1024 * 1024) {
      throw StateError('Native image dimensions exceed limit.');
    }
    if (image['runtimeType'] == 'vImage') {
      final suffix = image['suffix'] as String;
      final index = image['index'] as int;
      if (!(suffix == 'bg' || RegExp(r'^face_[0-9]+$').hasMatch(suffix)) ||
          index < 0 ||
          index >= 4096) {
        throw StateError('Invalid native video-image reference.');
      }
      final filename = 'data_${suffix}_${width}_$height.mp4';
      if (!streams.containsKey(filename)) {
        final embedded = _findEntry(material.toDart, filename);
        if (embedded != null) countBytes(embedded.length);
        streams[filename] = embedded == null ? null : base64Encode(embedded);
      }
      return {
        'frame': {
          'filename': filename,
          'index': index,
          'width': width,
          'height': height,
        },
      };
    }
    if (!['gImage', 'rImage'].contains(image['runtimeType'])) {
      throw UnsupportedError('This native image requires additional decoding.');
    }
    final bytes = _entry(material.toDart, image['bytesId'] as int);
    countBytes(bytes.length);
    return {'bytes': base64Encode(bytes)};
  }

  List<Map<String, Object>> facePatches(
    Map<String, dynamic> layer,
    Map<String, dynamic> imageMaterial,
    int width,
    int height,
  ) {
    final indexes = (imageMaterial['faceIndexes'] as List<dynamic>? ?? [])
        .cast<int>();
    final choices = (layer['favorFaceImageIndexes'] as List<dynamic>? ?? [])
        .cast<int>();
    if (choices.isEmpty) return [];
    if (choices.length != indexes.length || indexes.length > 128) {
      throw StateError('Invalid native face selection.');
    }
    final faces = descriptor['faces'] as List<dynamic>? ?? [];
    final patches = <Map<String, Object>>[];
    for (var i = 0; i < indexes.length; i++) {
      final face = faces[indexes[i]] as Map<String, dynamic>;
      final frameIndex = choices[i];
      if (frameIndex < 0 || frameIndex >= (face['imageNum'] as int)) continue;
      final left = face['left'] as int;
      final top = face['top'] as int;
      final w = (face['right'] as int) - left;
      final h = (face['bottom'] as int) - top;
      if (left < 0 ||
          top < 0 ||
          w <= 0 ||
          h <= 0 ||
          left + w > width ||
          top + h > height) {
        throw StateError('Invalid native face rectangle.');
      }
      patches.add({
        'left': left,
        'top': top,
        'width': w,
        'height': h,
        ...readImage({
          'runtimeType': 'vImage',
          'suffix': 'face_${face['index']}',
          'index': frameIndex,
          'width': w,
          'height': h,
        }),
      });
    }
    return patches;
  }

  for (final action in actions) {
    final index = action['index'] as int;
    if (!seen.add(index)) throw StateError('Duplicate native action.');
    final rawLayers = action['layers'] as List<dynamic>;
    final layers = rawLayers
        .where((layer) => layer['enabled'] != false)
        .toList();
    final backgroundLayers = layers
        .where(
          (layer) =>
              layer['runtimeType'] == 'material' ||
              (layout == 'video' && layer['runtimeType'] == 'video'),
        )
        .toList();
    if (backgroundLayers.length != 1 || (attachment && layers.length != 1)) {
      throw UnsupportedError('Native scene must have one background material.');
    }
    final layer = backgroundLayers.single;
    final match =
        materials[layer['materialIndex'] as int] as Map<String, dynamic>;
    final background = match['background'] as Map<String, dynamic>;
    if (layout == 'video' &&
        layer['runtimeType'] == 'video' &&
        background['runtimeType'] == 'video') {
      final path = background['posixFilePath'] ?? background['filePath'];
      if (path is! String || path.isEmpty)
        throw StateError('Native video path is missing.');
      results.add({'id': '$index', 'videoPath': path});
      continue;
    }
    final width = background['width'] as int;
    final height = background['height'] as int;
    final image = readImage(background);
    final patches = facePatches(layer, match, width, height);
    results.add({
      'id': '$index',
      ...image,
      'width': width,
      if (patches.isNotEmpty) 'faces': patches,
      'height': height,
      if (layers.length > 1)
        'canvas': buildNativeCanvas(
          layers: layers,
          albumTextures: descriptor['textures'] as List<dynamic>? ?? [],
          width: width,
          height: height,
          readImage: readImage,
        ),
    });
  }
  if (attachment) {
    final packet = _entry(sharing.toDart, 'att_encryption_data');
    final tree = _entry(material.toDart, 'att_file_tree');
    if (packet.isEmpty || packet.length > 1024 || tree.length > 1024 * 1024) {
      throw StateError('Native attachment descriptor exceeds limit.');
    }
    return jsonEncode({
      'layout': layout,
      'actions': results,
      'attachmentPacket': base64Encode(packet),
      'attachmentTree': base64Encode(tree),
      if (streams.isNotEmpty) 'streams': streams,
    }).toJS;
  }
  if (results.isEmpty) throw StateError('Native scene has no actions.');
  return jsonEncode({
    'layout': layout,
    'actions': results,
    if (streams.isNotEmpty) 'streams': streams,
  }).toJS;
}

/// Attachment root is not resolved with the scene authorization key.
JSString _resolveAttachment(JSUint8Array sharing, JSString attachmentKey) {
  return decryptString(
    _entry(sharing.toDart, 'att_encrypted_ipfs_hash'),
    attachmentKey.toDart,
  ).toJS;
}

void main() {
  decodeNativeTestScene = _decode.toJS;
  resolveNativeTestAttachment = _resolveAttachment.toJS;
}
