// Build an isolated two-action Hive sample for the signed publication test.
// Its packet is an opaque test value. No service will exchange it for a key.
import 'dart:convert';
import 'dart:io';

import 'package:hive_ce/hive_ce.dart';

Future<void> main(List<String> args) async {
  if (args.length != 1 || args.single.isEmpty) {
    throw ArgumentError(
      'Supply a new directory for the synthetic publication.',
    );
  }
  final root = Directory(args.single);
  if (await root.exists()) {
    throw ArgumentError('The output directory must not already exist.');
  }
  final image = await File.fromUri(
    Platform.script.resolve('../../tests/media/fixtures/red.png'),
  ).readAsBytes();
  await root.create(recursive: true);
  Hive.init(root.path);
  try {
    final sharing = await Hive.openBox<dynamic>('sharing_box');
    await sharing.put('thumbnail', image);
    final data = await Hive.openBox<dynamic>('data_box');
    await data.putAll({'first': image, 'second': image});
  } finally {
    await Hive.close();
  }

  await File.fromUri(root.uri.resolve('thumbnail')).writeAsBytes(image);
  final packet = base64Encode(utf8.encode('local-publication-fixture'));
  await File.fromUri(root.uri.resolve('web-scene-test-packets.json'))
      .writeAsString(jsonEncode([packet]));
}
