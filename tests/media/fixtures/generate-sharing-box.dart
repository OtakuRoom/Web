// Produce a real Hive CE fixture from self-created public thumbnails only.
import 'dart:io';
import 'dart:typed_data';
import 'package:hive_ce/hive_ce.dart';

Future<void> main(List<String> args) async {
  final folder = Directory(args[0]);
  final image = await File(args[1]).readAsBytes();
  final alternate = await File(args[2]).readAsBytes();
  Hive.init(folder.path);
  final box = await Hive.openBox<dynamic>('sharing_box', compactionStrategy: (entries, deleted) => false);
  try {
    // Sentinel synthetic bytes stand in for unrelated values; the browser must never read them.
    await box.put('asset', Uint8List.fromList(List<int>.filled(1024, 0x41)));
    await box.put('thumbnail', image);
    await box.put('meta', 'public synthetic metadata');
    await box.put('att_encryption_data', Uint8List.fromList(List<int>.filled(128, 0x42)));
    await box.put('thumbnail', alternate);
    await box.flush();
  } finally {
    await box.close();
  }
}
