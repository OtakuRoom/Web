// Self-created codec inputs. No actual content or account credentials.
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:hive_ce/hive_ce.dart';

import '../lib/native_crypto_snapshot.dart';

const key = 'synthetic-key-01';
const attachmentKey = 'synthetic-key-02';

Future<void> fixture(
  String name,
  Map<String, dynamic> descriptor,
  Map<dynamic, Uint8List> material, {
  String? attachmentRoot,
}) async {
  final sharing = await Hive.openBox<dynamic>('${name}_sharing');
  final data = await Hive.openBox<dynamic>('${name}_material');
  try {
    await sharing.put('asset', encryptString(jsonEncode(descriptor), key));
    if (attachmentRoot != null) {
      await sharing.put('att_encryption_data', Uint8List.fromList([1]));
      await sharing.put(
        'att_encrypted_ipfs_hash',
        encryptString(attachmentRoot, attachmentKey),
      );
    }
    await data.putAll(material);
  } finally {
    await sharing.close();
    await data.close();
  }
}

Future<void> main(List<String> args) async {
  Hive.init(args[0]);
  final png = await File(args[1]).readAsBytes();
  final image = {
    'runtimeType': 'gImage',
    'width': 16,
    'height': 16,
    'bytesId': 1,
  };
  final layer = {'runtimeType': 'material', 'materialIndex': 0};
  await fixture('unsupported', {'layout': 'futureLayout'}, {1: png});
  await fixture(
    'text',
    {
      'layout': 'text',
      'actions': [],
      'materials': [
        {
          'background': {
            'runtimeType': 'text',
            'mime': 'text/plain',
            'bytesId': 1,
          },
        },
      ],
    },
    {1: Uint8List.fromList(utf8.encode('Synthetic text only'))},
  );
  await fixture(
    'image',
    {
      'layout': 'stack',
      'actions': [
        {
          'index': 0,
          'layers': [layer],
        },
      ],
      'materials': [
        {'background': image},
      ],
    },
    {1: png},
  );
  await fixture(
    'complex',
    {
      'layout': 'stack',
      'actions': [
        {
          'index': 0,
          'layers': [
            layer,
            {
              'runtimeType': 'image',
              'index': 1,
              'textureIndexes': [1],
              'layerConfig': {'type': 'image'},
            },
          ],
        },
      ],
      'materials': [
        {'background': image},
      ],
      'textures': [
        {'index': 1, 'image': image},
      ],
    },
    {1: png},
  );
  await fixture(
    'video',
    {
      'layout': 'video',
      'actions': [
        {
          'index': 0,
          'layers': [
            {'runtimeType': 'video', 'materialIndex': 0},
          ],
        },
        {
          'index': 1,
          'layers': [
            {'runtimeType': 'material', 'materialIndex': 1},
          ],
        },
      ],
      'materials': [
        {
          'background': {
            'runtimeType': 'video',
            'posixFilePath': 'synthetic.mp4',
          },
        },
        {'background': image},
      ],
    },
    {1: png, 'att_file_tree': base64Decode(args[3])},
    attachmentRoot: args[2],
  );
}
