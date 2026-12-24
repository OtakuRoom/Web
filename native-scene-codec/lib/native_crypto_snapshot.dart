import 'dart:convert';
import 'dart:typed_data';

import 'package:encrypt/encrypt.dart';

/// Encrypts UTF-8 [source] with the application's legacy AES wire format.
///
/// The format uses an all-zero IV and is retained for compatibility; it must
/// not be treated as randomized authenticated encryption.
Uint8List encryptString(String source, String encryptionKey) {
  return AES(Key.fromUtf8(encryptionKey)).encrypt(utf8.encode(source), iv: IV.fromLength(16)).bytes;
}

/// Encrypts [source] with the application's legacy all-zero-IV AES format.
Uint8List encryptUint8List(Uint8List source, String encryptionKey) {
  return AES(Key.fromUtf8(encryptionKey)).encrypt(source, iv: IV.fromLength(16)).bytes;
}

/// Decrypts bytes produced by [encryptUint8List].
Uint8List decryptUint8List(Uint8List bytes, String encryptionKey) {
  return AES(Key.fromUtf8(encryptionKey)).decrypt(Encrypted(bytes), iv: IV.fromLength(16));
}

/// Decrypts bytes produced by [encryptString] and decodes the UTF-8 result.
String decryptString(Uint8List bytes, String encryptionKey) {
  return utf8.decode(
    AES(Key.fromUtf8(encryptionKey)).decrypt(Encrypted(bytes), iv: IV.fromLength(16)),
  );
}
