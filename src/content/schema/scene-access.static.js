/*eslint-disable block-scoped-var, id-length, no-control-regex, no-magic-numbers, no-mixed-operators, no-prototype-builtins, no-redeclare, no-shadow, no-var, sort-vars, default-case, jsdoc/require-param*/
import $protobuf from "protobufjs/minimal.js";

// Common aliases
const $Reader = $protobuf.Reader, $Writer = $protobuf.Writer, $util = $protobuf.util;
const $Object = $util.global.Object, $undefined = $util.global.undefined, $Error = $util.global.Error, $RangeError = $util.global.RangeError, $Array = $util.global.Array, $TypeError = $util.global.TypeError, $String = $util.global.String, $Number = $util.global.Number, $parseInt = $util.global.parseInt, $BigInt = $util.global.BigInt;

// Exported root namespace
const $root = $protobuf.roots["otakuroomSceneAccess"] || ($protobuf.roots["otakuroomSceneAccess"] = {});

export const album = $root.album = (() => {

    /**
     * Namespace album.
     * @exports album
     * @namespace
     */
    const album = {};

    album.SceneMetaList = (function() {

        /**
         * Properties of a SceneMetaList.
         * @typedef {Object} album.SceneMetaList.$Properties
         * @property {Array.<album.SceneMeta.$Properties>|null} [scenes] SceneMetaList scenes
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a SceneMetaList.
         * @memberof album
         * @interface ISceneMetaList
         * @augments album.SceneMetaList.$Properties
         * @deprecated Use album.SceneMetaList.$Properties instead.
         */

        /**
         * Shape of a SceneMetaList.
         * @typedef {album.SceneMetaList.$Properties} album.SceneMetaList.$Shape
         */

        /**
         * Constructs a new SceneMetaList.
         * @memberof album
         * @classdesc Represents a SceneMetaList.
         * @constructor
         * @param {album.SceneMetaList.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const SceneMetaList = function (properties) {
            this.scenes = [];
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * SceneMetaList scenes.
         * @member {Array.<album.SceneMeta.$Properties>} scenes
         * @memberof album.SceneMetaList
         * @instance
         */
        SceneMetaList.prototype.scenes = $util.emptyArray;

        /**
         * Creates a new SceneMetaList instance using the specified properties.
         * @function create
         * @memberof album.SceneMetaList
         * @static
         * @param {album.SceneMetaList.$Properties=} [properties] Properties to set
         * @returns {album.SceneMetaList} SceneMetaList instance
         * @type {{
         *   (properties: album.SceneMetaList.$Shape): album.SceneMetaList & album.SceneMetaList.$Shape;
         *   (properties?: album.SceneMetaList.$Properties): album.SceneMetaList;
         * }}
         */
        SceneMetaList.create = function(properties) {
            return new SceneMetaList(properties);
        };

        /**
         * Encodes the specified SceneMetaList message. Does not implicitly {@link album.SceneMetaList.verify|verify} messages.
         * @function encode
         * @memberof album.SceneMetaList
         * @static
         * @param {album.SceneMetaList.$Properties} message SceneMetaList message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SceneMetaList.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.scenes != null && message.scenes.length)
                for (let i = 0; i < message.scenes.length; ++i)
                    $root.album.SceneMeta.encode(message.scenes[i], writer.uint32(/* id 1, wireType 2 =*/10).fork(), _depth + 1).ldelim();
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified SceneMetaList message, length delimited. Does not implicitly {@link album.SceneMetaList.verify|verify} messages.
         * @function encodeDelimited
         * @memberof album.SceneMetaList
         * @static
         * @param {album.SceneMetaList.$Properties} message SceneMetaList message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SceneMetaList.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a SceneMetaList message from the specified reader or buffer.
         * @function decode
         * @memberof album.SceneMetaList
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {album.SceneMetaList & album.SceneMetaList.$Shape} SceneMetaList
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SceneMetaList.decode = function (reader, length, _end, _depth, _target) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $Reader.recursionLimit)
                throw $Error("max depth exceeded");
            let end, message;
            if (length === $undefined)
                end = reader.len;
            else {
                end = reader.pos + length;
                if (end > reader.len)
                    throw $RangeError("index out of range");
                length = reader.len;
                reader.len = end;
            }
            message = _target || new $root.album.SceneMetaList();
            while (reader.pos < end) {
                let start = reader.pos;
                let tag = reader.tag();
                if (tag === _end) {
                    _end = $undefined;
                    break;
                }
                let wireType = tag & 7;
                switch (tag >>>= 3) {
                case 1: {
                        if (wireType !== 2)
                            break;
                        if (!(message.scenes && message.scenes.length))
                            message.scenes = [];
                        message.scenes.push($root.album.SceneMeta.decode(reader, reader.size(), $undefined, _depth + 1));
                        continue;
                    }
                }
                reader.skipType(wireType, _depth, tag);
                if (!reader.discardUnknown) {
                    $util.makeProp(message, "$unknowns", false);
                    (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                }
            }
            if (length !== $undefined) {
                if (reader.pos !== end)
                    throw $RangeError("index out of range");
                reader.len = length;
            }
            if (_end !== $undefined)
                throw $Error("missing end group");
            return message;
        };

        /**
         * Decodes a SceneMetaList message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof album.SceneMetaList
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {album.SceneMetaList & album.SceneMetaList.$Shape} SceneMetaList
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SceneMetaList.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a SceneMetaList message.
         * @function verify
         * @memberof album.SceneMetaList
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        SceneMetaList.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.scenes != null && $Object.hasOwnProperty.call(message, "scenes")) {
                if (!$Array.isArray(message.scenes))
                    return "scenes: array expected";
                for (let i = 0; i < message.scenes.length; ++i) {
                    let error = $root.album.SceneMeta.verify(message.scenes[i], _depth + 1);
                    if (error)
                        return "scenes." + error;
                }
            }
            return null;
        };

        /**
         * Creates a SceneMetaList message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof album.SceneMetaList
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {album.SceneMetaList} SceneMetaList
         */
        SceneMetaList.fromObject = function (object, _depth) {
            if (object instanceof $root.album.SceneMetaList)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".album.SceneMetaList: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.album.SceneMetaList();
            if (object.scenes) {
                if (!$Array.isArray(object.scenes))
                    throw $TypeError(".album.SceneMetaList.scenes: array expected");
                message.scenes = $Array(object.scenes.length);
                for (let i = 0; i < object.scenes.length; ++i) {
                    if (!$util.isObject(object.scenes[i]))
                        throw $TypeError(".album.SceneMetaList.scenes: object expected");
                    message.scenes[i] = $root.album.SceneMeta.fromObject(object.scenes[i], _depth + 1);
                }
            }
            return message;
        };

        /**
         * Creates a plain object from a SceneMetaList message. Also converts values to other types if specified.
         * @function toObject
         * @memberof album.SceneMetaList
         * @static
         * @param {album.SceneMetaList} message SceneMetaList
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        SceneMetaList.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.arrays || options.defaults)
                object.scenes = [];
            if (message.scenes && message.scenes.length) {
                object.scenes = $Array(message.scenes.length);
                for (let j = 0; j < message.scenes.length; ++j)
                    object.scenes[j] = $root.album.SceneMeta.toObject(message.scenes[j], options, _depth + 1);
            }
            return object;
        };

        /**
         * Converts this SceneMetaList to JSON.
         * @function toJSON
         * @memberof album.SceneMetaList
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        SceneMetaList.prototype.toJSON = function() {
            return SceneMetaList.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for SceneMetaList
         * @function getTypeUrl
         * @memberof album.SceneMetaList
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        SceneMetaList.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/album.SceneMetaList";
        };

        return SceneMetaList;
    })();

    album.SceneMeta = (function() {

        /**
         * Properties of a SceneMeta.
         * @typedef {Object} album.SceneMeta.$Properties
         * @property {string|null} [identity] SceneMeta identity
         * @property {Uint8Array|null} [encryptionDataBytes] SceneMeta encryptionDataBytes
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a SceneMeta.
         * @memberof album
         * @interface ISceneMeta
         * @augments album.SceneMeta.$Properties
         * @deprecated Use album.SceneMeta.$Properties instead.
         */

        /**
         * Shape of a SceneMeta.
         * @typedef {album.SceneMeta.$Properties} album.SceneMeta.$Shape
         */

        /**
         * Constructs a new SceneMeta.
         * @memberof album
         * @classdesc Represents a SceneMeta.
         * @constructor
         * @param {album.SceneMeta.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const SceneMeta = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * SceneMeta identity.
         * @member {string} identity
         * @memberof album.SceneMeta
         * @instance
         */
        SceneMeta.prototype.identity = "";

        /**
         * SceneMeta encryptionDataBytes.
         * @member {Uint8Array} encryptionDataBytes
         * @memberof album.SceneMeta
         * @instance
         */
        SceneMeta.prototype.encryptionDataBytes = $util.newBuffer([]);

        /**
         * Creates a new SceneMeta instance using the specified properties.
         * @function create
         * @memberof album.SceneMeta
         * @static
         * @param {album.SceneMeta.$Properties=} [properties] Properties to set
         * @returns {album.SceneMeta} SceneMeta instance
         * @type {{
         *   (properties: album.SceneMeta.$Shape): album.SceneMeta & album.SceneMeta.$Shape;
         *   (properties?: album.SceneMeta.$Properties): album.SceneMeta;
         * }}
         */
        SceneMeta.create = function(properties) {
            return new SceneMeta(properties);
        };

        /**
         * Encodes the specified SceneMeta message. Does not implicitly {@link album.SceneMeta.verify|verify} messages.
         * @function encode
         * @memberof album.SceneMeta
         * @static
         * @param {album.SceneMeta.$Properties} message SceneMeta message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SceneMeta.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.identity != null && $Object.hasOwnProperty.call(message, "identity") && message.identity !== "")
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.identity);
            if (message.encryptionDataBytes != null && $Object.hasOwnProperty.call(message, "encryptionDataBytes") && message.encryptionDataBytes.length)
                writer.uint32(/* id 4, wireType 2 =*/34).bytes(message.encryptionDataBytes);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified SceneMeta message, length delimited. Does not implicitly {@link album.SceneMeta.verify|verify} messages.
         * @function encodeDelimited
         * @memberof album.SceneMeta
         * @static
         * @param {album.SceneMeta.$Properties} message SceneMeta message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SceneMeta.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a SceneMeta message from the specified reader or buffer.
         * @function decode
         * @memberof album.SceneMeta
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {album.SceneMeta & album.SceneMeta.$Shape} SceneMeta
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SceneMeta.decode = function (reader, length, _end, _depth, _target) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $Reader.recursionLimit)
                throw $Error("max depth exceeded");
            let end, message, value;
            if (length === $undefined)
                end = reader.len;
            else {
                end = reader.pos + length;
                if (end > reader.len)
                    throw $RangeError("index out of range");
                length = reader.len;
                reader.len = end;
            }
            message = _target || new $root.album.SceneMeta();
            while (reader.pos < end) {
                let start = reader.pos;
                let tag = reader.tag();
                if (tag === _end) {
                    _end = $undefined;
                    break;
                }
                let wireType = tag & 7;
                switch (tag >>>= 3) {
                case 1: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.identity = value;
                        else
                            delete message.identity;
                        continue;
                    }
                case 4: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.bytes()).length)
                            message.encryptionDataBytes = value;
                        else
                            delete message.encryptionDataBytes;
                        continue;
                    }
                }
                reader.skipType(wireType, _depth, tag);
                if (!reader.discardUnknown) {
                    $util.makeProp(message, "$unknowns", false);
                    (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                }
            }
            if (length !== $undefined) {
                if (reader.pos !== end)
                    throw $RangeError("index out of range");
                reader.len = length;
            }
            if (_end !== $undefined)
                throw $Error("missing end group");
            return message;
        };

        /**
         * Decodes a SceneMeta message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof album.SceneMeta
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {album.SceneMeta & album.SceneMeta.$Shape} SceneMeta
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SceneMeta.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a SceneMeta message.
         * @function verify
         * @memberof album.SceneMeta
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        SceneMeta.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.identity != null && $Object.hasOwnProperty.call(message, "identity"))
                if (!$util.isString(message.identity))
                    return "identity: string expected";
            if (message.encryptionDataBytes != null && $Object.hasOwnProperty.call(message, "encryptionDataBytes"))
                if (!(message.encryptionDataBytes && typeof message.encryptionDataBytes.length === "number" || $util.isString(message.encryptionDataBytes)))
                    return "encryptionDataBytes: buffer expected";
            return null;
        };

        /**
         * Creates a SceneMeta message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof album.SceneMeta
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {album.SceneMeta} SceneMeta
         */
        SceneMeta.fromObject = function (object, _depth) {
            if (object instanceof $root.album.SceneMeta)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".album.SceneMeta: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.album.SceneMeta();
            if (object.identity != null)
                if (typeof object.identity !== "string" || object.identity.length)
                    message.identity = $String(object.identity);
            if (object.encryptionDataBytes != null)
                if (object.encryptionDataBytes.length)
                    if (typeof object.encryptionDataBytes === "string")
                        $util.base64.decode(object.encryptionDataBytes, message.encryptionDataBytes = $util.newBuffer($util.base64.length(object.encryptionDataBytes)), 0);
                    else if (object.encryptionDataBytes.length >= 0)
                        message.encryptionDataBytes = object.encryptionDataBytes;
            return message;
        };

        /**
         * Creates a plain object from a SceneMeta message. Also converts values to other types if specified.
         * @function toObject
         * @memberof album.SceneMeta
         * @static
         * @param {album.SceneMeta} message SceneMeta
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        SceneMeta.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.identity = "";
                if (options.bytes === $String)
                    object.encryptionDataBytes = "";
                else {
                    object.encryptionDataBytes = [];
                    if (options.bytes !== $Array)
                        object.encryptionDataBytes = $util.newBuffer(object.encryptionDataBytes);
                }
            }
            if (message.identity != null && $Object.hasOwnProperty.call(message, "identity"))
                object.identity = message.identity;
            if (message.encryptionDataBytes != null && $Object.hasOwnProperty.call(message, "encryptionDataBytes"))
                object.encryptionDataBytes = options.bytes === $String ? $util.base64.encode(message.encryptionDataBytes, 0, message.encryptionDataBytes.length) : options.bytes === $Array ? $Array.prototype.slice.call(message.encryptionDataBytes) : message.encryptionDataBytes;
            return object;
        };

        /**
         * Converts this SceneMeta to JSON.
         * @function toJSON
         * @memberof album.SceneMeta
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        SceneMeta.prototype.toJSON = function() {
            return SceneMeta.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for SceneMeta
         * @function getTypeUrl
         * @memberof album.SceneMeta
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        SceneMeta.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/album.SceneMeta";
        };

        return SceneMeta;
    })();

    album.FileTree = (function() {

        /**
         * Properties of a FileTree.
         * @typedef {Object} album.FileTree.$Properties
         * @property {album.FileTreeNode.$Properties|null} [root] FileTree root
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a FileTree.
         * @memberof album
         * @interface IFileTree
         * @augments album.FileTree.$Properties
         * @deprecated Use album.FileTree.$Properties instead.
         */

        /**
         * Shape of a FileTree.
         * @typedef {album.FileTree.$Properties} album.FileTree.$Shape
         */

        /**
         * Constructs a new FileTree.
         * @memberof album
         * @classdesc Represents a FileTree.
         * @constructor
         * @param {album.FileTree.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const FileTree = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * FileTree root.
         * @member {album.FileTreeNode.$Properties|null|undefined} root
         * @memberof album.FileTree
         * @instance
         */
        FileTree.prototype.root = null;

        /**
         * Creates a new FileTree instance using the specified properties.
         * @function create
         * @memberof album.FileTree
         * @static
         * @param {album.FileTree.$Properties=} [properties] Properties to set
         * @returns {album.FileTree} FileTree instance
         * @type {{
         *   (properties: album.FileTree.$Shape): album.FileTree & album.FileTree.$Shape;
         *   (properties?: album.FileTree.$Properties): album.FileTree;
         * }}
         */
        FileTree.create = function(properties) {
            return new FileTree(properties);
        };

        /**
         * Encodes the specified FileTree message. Does not implicitly {@link album.FileTree.verify|verify} messages.
         * @function encode
         * @memberof album.FileTree
         * @static
         * @param {album.FileTree.$Properties} message FileTree message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        FileTree.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.root != null && $Object.hasOwnProperty.call(message, "root"))
                $root.album.FileTreeNode.encode(message.root, writer.uint32(/* id 1, wireType 2 =*/10).fork(), _depth + 1).ldelim();
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified FileTree message, length delimited. Does not implicitly {@link album.FileTree.verify|verify} messages.
         * @function encodeDelimited
         * @memberof album.FileTree
         * @static
         * @param {album.FileTree.$Properties} message FileTree message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        FileTree.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a FileTree message from the specified reader or buffer.
         * @function decode
         * @memberof album.FileTree
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {album.FileTree & album.FileTree.$Shape} FileTree
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        FileTree.decode = function (reader, length, _end, _depth, _target) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $Reader.recursionLimit)
                throw $Error("max depth exceeded");
            let end, message, value;
            if (length === $undefined)
                end = reader.len;
            else {
                end = reader.pos + length;
                if (end > reader.len)
                    throw $RangeError("index out of range");
                length = reader.len;
                reader.len = end;
            }
            message = _target || new $root.album.FileTree();
            while (reader.pos < end) {
                let start = reader.pos;
                let tag = reader.tag();
                if (tag === _end) {
                    _end = $undefined;
                    break;
                }
                let wireType = tag & 7;
                switch (tag >>>= 3) {
                case 1: {
                        if (wireType !== 2)
                            break;
                        message.root = $root.album.FileTreeNode.decode(reader, reader.size(), $undefined, _depth + 1, message.root);
                        continue;
                    }
                }
                reader.skipType(wireType, _depth, tag);
                if (!reader.discardUnknown) {
                    $util.makeProp(message, "$unknowns", false);
                    (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                }
            }
            if (length !== $undefined) {
                if (reader.pos !== end)
                    throw $RangeError("index out of range");
                reader.len = length;
            }
            if (_end !== $undefined)
                throw $Error("missing end group");
            return message;
        };

        /**
         * Decodes a FileTree message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof album.FileTree
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {album.FileTree & album.FileTree.$Shape} FileTree
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        FileTree.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a FileTree message.
         * @function verify
         * @memberof album.FileTree
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        FileTree.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.root != null && $Object.hasOwnProperty.call(message, "root")) {
                let error = $root.album.FileTreeNode.verify(message.root, _depth + 1);
                if (error)
                    return "root." + error;
            }
            return null;
        };

        /**
         * Creates a FileTree message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof album.FileTree
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {album.FileTree} FileTree
         */
        FileTree.fromObject = function (object, _depth) {
            if (object instanceof $root.album.FileTree)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".album.FileTree: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.album.FileTree();
            if (object.root != null) {
                if (!$util.isObject(object.root))
                    throw $TypeError(".album.FileTree.root: object expected");
                message.root = $root.album.FileTreeNode.fromObject(object.root, _depth + 1);
            }
            return message;
        };

        /**
         * Creates a plain object from a FileTree message. Also converts values to other types if specified.
         * @function toObject
         * @memberof album.FileTree
         * @static
         * @param {album.FileTree} message FileTree
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        FileTree.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults)
                object.root = null;
            if (message.root != null && $Object.hasOwnProperty.call(message, "root"))
                object.root = $root.album.FileTreeNode.toObject(message.root, options, _depth + 1);
            return object;
        };

        /**
         * Converts this FileTree to JSON.
         * @function toJSON
         * @memberof album.FileTree
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        FileTree.prototype.toJSON = function() {
            return FileTree.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for FileTree
         * @function getTypeUrl
         * @memberof album.FileTree
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        FileTree.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/album.FileTree";
        };

        return FileTree;
    })();

    album.FileTreeNode = (function() {

        /**
         * Properties of a FileTreeNode.
         * @typedef {Object} album.FileTreeNode.$Properties
         * @property {Array.<album.FileTreeNode.$Properties>|null} [children] FileTreeNode children
         * @property {album.FileTreeNode.Type|null} [type] FileTreeNode type
         * @property {string|null} [name] FileTreeNode name
         * @property {number|Long|null} [size] FileTreeNode size
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a FileTreeNode.
         * @memberof album
         * @interface IFileTreeNode
         * @augments album.FileTreeNode.$Properties
         * @deprecated Use album.FileTreeNode.$Properties instead.
         */

        /**
         * Shape of a FileTreeNode.
         * @typedef {album.FileTreeNode.$Properties} album.FileTreeNode.$Shape
         */

        /**
         * Constructs a new FileTreeNode.
         * @memberof album
         * @classdesc Represents a FileTreeNode.
         * @constructor
         * @param {album.FileTreeNode.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const FileTreeNode = function (properties) {
            this.children = [];
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * FileTreeNode children.
         * @member {Array.<album.FileTreeNode.$Properties>} children
         * @memberof album.FileTreeNode
         * @instance
         */
        FileTreeNode.prototype.children = $util.emptyArray;

        /**
         * FileTreeNode type.
         * @member {album.FileTreeNode.Type} type
         * @memberof album.FileTreeNode
         * @instance
         */
        FileTreeNode.prototype.type = 0;

        /**
         * FileTreeNode name.
         * @member {string} name
         * @memberof album.FileTreeNode
         * @instance
         */
        FileTreeNode.prototype.name = "";

        /**
         * FileTreeNode size.
         * @member {number|Long} size
         * @memberof album.FileTreeNode
         * @instance
         */
        FileTreeNode.prototype.size = $util.Long ? $util.Long.fromBits(0,0,false) : 0;

        /**
         * Creates a new FileTreeNode instance using the specified properties.
         * @function create
         * @memberof album.FileTreeNode
         * @static
         * @param {album.FileTreeNode.$Properties=} [properties] Properties to set
         * @returns {album.FileTreeNode} FileTreeNode instance
         * @type {{
         *   (properties: album.FileTreeNode.$Shape): album.FileTreeNode & album.FileTreeNode.$Shape;
         *   (properties?: album.FileTreeNode.$Properties): album.FileTreeNode;
         * }}
         */
        FileTreeNode.create = function(properties) {
            return new FileTreeNode(properties);
        };

        /**
         * Encodes the specified FileTreeNode message. Does not implicitly {@link album.FileTreeNode.verify|verify} messages.
         * @function encode
         * @memberof album.FileTreeNode
         * @static
         * @param {album.FileTreeNode.$Properties} message FileTreeNode message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        FileTreeNode.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.children != null && message.children.length)
                for (let i = 0; i < message.children.length; ++i)
                    $root.album.FileTreeNode.encode(message.children[i], writer.uint32(/* id 1, wireType 2 =*/10).fork(), _depth + 1).ldelim();
            if (message.type != null && $Object.hasOwnProperty.call(message, "type") && message.type !== 0)
                writer.uint32(/* id 2, wireType 0 =*/16).int32(message.type);
            if (message.name != null && $Object.hasOwnProperty.call(message, "name") && message.name !== "")
                writer.uint32(/* id 3, wireType 2 =*/26).string(message.name);
            if (message.size != null && $Object.hasOwnProperty.call(message, "size") && (typeof message.size === "object" ? message.size.low || message.size.high : message.size !== 0))
                writer.uint32(/* id 4, wireType 0 =*/32).int64(message.size);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified FileTreeNode message, length delimited. Does not implicitly {@link album.FileTreeNode.verify|verify} messages.
         * @function encodeDelimited
         * @memberof album.FileTreeNode
         * @static
         * @param {album.FileTreeNode.$Properties} message FileTreeNode message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        FileTreeNode.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a FileTreeNode message from the specified reader or buffer.
         * @function decode
         * @memberof album.FileTreeNode
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {album.FileTreeNode & album.FileTreeNode.$Shape} FileTreeNode
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        FileTreeNode.decode = function (reader, length, _end, _depth, _target) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $Reader.recursionLimit)
                throw $Error("max depth exceeded");
            let end, message, value;
            if (length === $undefined)
                end = reader.len;
            else {
                end = reader.pos + length;
                if (end > reader.len)
                    throw $RangeError("index out of range");
                length = reader.len;
                reader.len = end;
            }
            message = _target || new $root.album.FileTreeNode();
            while (reader.pos < end) {
                let start = reader.pos;
                let tag = reader.tag();
                if (tag === _end) {
                    _end = $undefined;
                    break;
                }
                let wireType = tag & 7;
                switch (tag >>>= 3) {
                case 1: {
                        if (wireType !== 2)
                            break;
                        if (!(message.children && message.children.length))
                            message.children = [];
                        message.children.push($root.album.FileTreeNode.decode(reader, reader.size(), $undefined, _depth + 1));
                        continue;
                    }
                case 2: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.type = value;
                        else
                            delete message.type;
                        continue;
                    }
                case 3: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.name = value;
                        else
                            delete message.name;
                        continue;
                    }
                case 4: {
                        if (wireType !== 0)
                            break;
                        if (typeof (value = reader.int64()) === "object" ? value.low || value.high : value !== 0)
                            message.size = value;
                        else
                            delete message.size;
                        continue;
                    }
                }
                reader.skipType(wireType, _depth, tag);
                if (!reader.discardUnknown) {
                    $util.makeProp(message, "$unknowns", false);
                    (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                }
            }
            if (length !== $undefined) {
                if (reader.pos !== end)
                    throw $RangeError("index out of range");
                reader.len = length;
            }
            if (_end !== $undefined)
                throw $Error("missing end group");
            return message;
        };

        /**
         * Decodes a FileTreeNode message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof album.FileTreeNode
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {album.FileTreeNode & album.FileTreeNode.$Shape} FileTreeNode
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        FileTreeNode.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a FileTreeNode message.
         * @function verify
         * @memberof album.FileTreeNode
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        FileTreeNode.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.children != null && $Object.hasOwnProperty.call(message, "children")) {
                if (!$Array.isArray(message.children))
                    return "children: array expected";
                for (let i = 0; i < message.children.length; ++i) {
                    let error = $root.album.FileTreeNode.verify(message.children[i], _depth + 1);
                    if (error)
                        return "children." + error;
                }
            }
            if (message.type != null && $Object.hasOwnProperty.call(message, "type"))
                if (typeof message.type !== "number" || (message.type | 0) !== message.type)
                    return "type: enum value expected";
            if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                if (!$util.isString(message.name))
                    return "name: string expected";
            if (message.size != null && $Object.hasOwnProperty.call(message, "size"))
                if (!$util.isInteger(message.size) && !(message.size && $util.isInteger(message.size.low) && $util.isInteger(message.size.high)))
                    return "size: integer|Long expected";
            return null;
        };

        /**
         * Creates a FileTreeNode message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof album.FileTreeNode
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {album.FileTreeNode} FileTreeNode
         */
        FileTreeNode.fromObject = function (object, _depth) {
            if (object instanceof $root.album.FileTreeNode)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".album.FileTreeNode: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.album.FileTreeNode();
            if (object.children) {
                if (!$Array.isArray(object.children))
                    throw $TypeError(".album.FileTreeNode.children: array expected");
                message.children = $Array(object.children.length);
                for (let i = 0; i < object.children.length; ++i) {
                    if (!$util.isObject(object.children[i]))
                        throw $TypeError(".album.FileTreeNode.children: object expected");
                    message.children[i] = $root.album.FileTreeNode.fromObject(object.children[i], _depth + 1);
                }
            }
            if (object.type !== 0 && (typeof object.type !== "string" || $root.album.FileTreeNode.Type[object.type] !== 0))
                switch (object.type) {
                case "DIRECTORY":
                case 0:
                    message.type = 0;
                    break;
                case "LINK":
                case 1:
                    message.type = 1;
                    break;
                case "FILE":
                case 2:
                    message.type = 2;
                    break;
                default:
                    if (typeof object.type === "number" && (object.type | 0) === object.type)
                        message.type = object.type;
                }
            if (object.name != null)
                if (typeof object.name !== "string" || object.name.length)
                    message.name = $String(object.name);
            if (object.size != null)
                if (typeof object.size === "object" ? object.size.low || object.size.high : $Number(object.size) !== 0)
                    if ($util.Long)
                        message.size = $util.Long.fromValue(object.size, false);
                    else if (typeof object.size === "string")
                        message.size = $parseInt(object.size, 10);
                    else if (typeof object.size === "number")
                        message.size = object.size;
                    else if (typeof object.size === "object")
                        message.size = new $util.LongBits(object.size.low >>> 0, object.size.high >>> 0).toNumber();
            return message;
        };

        /**
         * Creates a plain object from a FileTreeNode message. Also converts values to other types if specified.
         * @function toObject
         * @memberof album.FileTreeNode
         * @static
         * @param {album.FileTreeNode} message FileTreeNode
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        FileTreeNode.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.arrays || options.defaults)
                object.children = [];
            if (options.defaults) {
                object.type = options.enums === $String ? "DIRECTORY" : 0;
                object.name = "";
                if ($util.Long) {
                    let long = new $util.Long(0, 0, false);
                    object.size = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                } else
                    object.size = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
            }
            if (message.children && message.children.length) {
                object.children = $Array(message.children.length);
                for (let j = 0; j < message.children.length; ++j)
                    object.children[j] = $root.album.FileTreeNode.toObject(message.children[j], options, _depth + 1);
            }
            if (message.type != null && $Object.hasOwnProperty.call(message, "type"))
                object.type = options.enums === $String ? $root.album.FileTreeNode.Type[message.type] === $undefined ? message.type : $root.album.FileTreeNode.Type[message.type] : message.type;
            if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                object.name = message.name;
            if (message.size != null && $Object.hasOwnProperty.call(message, "size"))
                if (typeof $BigInt !== "undefined" && options.longs === $BigInt)
                    object.size = typeof message.size === "number" ? $BigInt(message.size) : $util.Long.fromBits(message.size.low >>> 0, message.size.high >>> 0, false).toBigInt();
                else if (typeof message.size === "number")
                    object.size = options.longs === $String ? $String(message.size) : message.size;
                else
                    object.size = options.longs === $String ? $util.Long.prototype.toString.call(message.size) : options.longs === $Number ? new $util.LongBits(message.size.low >>> 0, message.size.high >>> 0).toNumber() : message.size;
            return object;
        };

        /**
         * Converts this FileTreeNode to JSON.
         * @function toJSON
         * @memberof album.FileTreeNode
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        FileTreeNode.prototype.toJSON = function() {
            return FileTreeNode.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for FileTreeNode
         * @function getTypeUrl
         * @memberof album.FileTreeNode
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        FileTreeNode.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/album.FileTreeNode";
        };

        /**
         * Type enum.
         * @name album.FileTreeNode.Type
         * @enum {number}
         * @property {number} DIRECTORY=0 DIRECTORY value
         * @property {number} LINK=1 LINK value
         * @property {number} FILE=2 FILE value
         */
        FileTreeNode.Type = (function() {
            const valuesById = $Object.create(null), values = $Object.create(valuesById);
            values[valuesById[0] = "DIRECTORY"] = 0;
            values[valuesById[1] = "LINK"] = 1;
            values[valuesById[2] = "FILE"] = 2;
            return values;
        })();

        return FileTreeNode;
    })();

    return album;
})();

export {
  $root as default
};
