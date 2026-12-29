/*eslint-disable block-scoped-var, id-length, no-control-regex, no-magic-numbers, no-mixed-operators, no-prototype-builtins, no-redeclare, no-shadow, no-var, sort-vars, default-case, jsdoc/require-param*/
import $protobuf from "protobufjs/minimal.js";

// Common aliases
const $Reader = $protobuf.Reader, $Writer = $protobuf.Writer, $util = $protobuf.util;
const $Object = $util.global.Object, $undefined = $util.global.undefined, $Error = $util.global.Error, $RangeError = $util.global.RangeError, $Array = $util.global.Array, $TypeError = $util.global.TypeError, $String = $util.global.String, $Number = $util.global.Number, $isFinite = $util.global.isFinite, $Boolean = $util.global.Boolean, $parseInt = $util.global.parseInt, $BigInt = $util.global.BigInt;

// Exported root namespace
const $root = $protobuf.roots["otakuroomPublication"] || ($protobuf.roots["otakuroomPublication"] = {});

export const p2p = $root.p2p = (() => {

    /**
     * Namespace p2p.
     * @exports p2p
     * @namespace
     */
    const p2p = {};

    p2p.Source = (function() {

        /**
         * Properties of a Source.
         * @typedef {Object} p2p.Source.$Properties
         * @property {string|null} [name] Source name
         * @property {string|null} [description] Source description
         * @property {string|null} [publisherName] Source publisherName
         * @property {Array.<album.Manifest.$Properties>|null} [manifests] Source manifests
         * @property {Uint8Array|null} [iconBytes] Source iconBytes
         * @property {Array.<number>|null} [tagIds] Source tagIds
         * @property {Object.<string,p2p.Tag.$Properties>|null} [tags] Source tags
         * @property {Array.<album.Filter.$Properties>|null} [filters] Source filters
         * @property {p2p.SourceAdvertisementConfig.$Properties|null} [giftAdvertisement] Source giftAdvertisement
         * @property {number|null} [publishedTimestamp] Source publishedTimestamp
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a Source.
         * @memberof p2p
         * @interface ISource
         * @augments p2p.Source.$Properties
         * @deprecated Use p2p.Source.$Properties instead.
         */

        /**
         * Shape of a Source.
         * @typedef {p2p.Source.$Properties} p2p.Source.$Shape
         */

        /**
         * Constructs a new Source.
         * @memberof p2p
         * @classdesc Represents a Source.
         * @constructor
         * @param {p2p.Source.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const Source = function (properties) {
            this.manifests = [];
            this.tagIds = [];
            this.tags = {};
            this.filters = [];
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * Source name.
         * @member {string} name
         * @memberof p2p.Source
         * @instance
         */
        Source.prototype.name = "";

        /**
         * Source description.
         * @member {string} description
         * @memberof p2p.Source
         * @instance
         */
        Source.prototype.description = "";

        /**
         * Source publisherName.
         * @member {string} publisherName
         * @memberof p2p.Source
         * @instance
         */
        Source.prototype.publisherName = "";

        /**
         * Source manifests.
         * @member {Array.<album.Manifest.$Properties>} manifests
         * @memberof p2p.Source
         * @instance
         */
        Source.prototype.manifests = $util.emptyArray;

        /**
         * Source iconBytes.
         * @member {Uint8Array} iconBytes
         * @memberof p2p.Source
         * @instance
         */
        Source.prototype.iconBytes = $util.newBuffer([]);

        /**
         * Source tagIds.
         * @member {Array.<number>} tagIds
         * @memberof p2p.Source
         * @instance
         */
        Source.prototype.tagIds = $util.emptyArray;

        /**
         * Source tags.
         * @member {Object.<string,p2p.Tag.$Properties>} tags
         * @memberof p2p.Source
         * @instance
         */
        Source.prototype.tags = $util.emptyObject;

        /**
         * Source filters.
         * @member {Array.<album.Filter.$Properties>} filters
         * @memberof p2p.Source
         * @instance
         */
        Source.prototype.filters = $util.emptyArray;

        /**
         * Source giftAdvertisement.
         * @member {p2p.SourceAdvertisementConfig.$Properties|null|undefined} giftAdvertisement
         * @memberof p2p.Source
         * @instance
         */
        Source.prototype.giftAdvertisement = null;

        /**
         * Source publishedTimestamp.
         * @member {number} publishedTimestamp
         * @memberof p2p.Source
         * @instance
         */
        Source.prototype.publishedTimestamp = 0;

        /**
         * Creates a new Source instance using the specified properties.
         * @function create
         * @memberof p2p.Source
         * @static
         * @param {p2p.Source.$Properties=} [properties] Properties to set
         * @returns {p2p.Source} Source instance
         * @type {{
         *   (properties: p2p.Source.$Shape): p2p.Source & p2p.Source.$Shape;
         *   (properties?: p2p.Source.$Properties): p2p.Source;
         * }}
         */
        Source.create = function(properties) {
            return new Source(properties);
        };

        /**
         * Encodes the specified Source message. Does not implicitly {@link p2p.Source.verify|verify} messages.
         * @function encode
         * @memberof p2p.Source
         * @static
         * @param {p2p.Source.$Properties} message Source message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Source.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.name != null && $Object.hasOwnProperty.call(message, "name") && message.name !== "")
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.name);
            if (message.description != null && $Object.hasOwnProperty.call(message, "description") && message.description !== "")
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.description);
            if (message.publisherName != null && $Object.hasOwnProperty.call(message, "publisherName") && message.publisherName !== "")
                writer.uint32(/* id 4, wireType 2 =*/34).string(message.publisherName);
            if (message.tagIds != null && message.tagIds.length)
                writer.uint32(/* id 5, wireType 2 =*/42).int32s(message.tagIds);
            if (message.filters != null && message.filters.length)
                for (let i = 0; i < message.filters.length; ++i)
                    $root.album.Filter.encode(message.filters[i], writer.uint32(/* id 6, wireType 2 =*/50).fork(), _depth + 1).ldelim();
            if (message.iconBytes != null && $Object.hasOwnProperty.call(message, "iconBytes") && message.iconBytes.length)
                writer.uint32(/* id 7, wireType 2 =*/58).bytes(message.iconBytes);
            if (message.tags != null && $Object.hasOwnProperty.call(message, "tags"))
                for (let keys = $Object.keys(message.tags), i = 0; i < keys.length; ++i) {
                    writer.uint32(/* id 9, wireType 2 =*/74).fork().uint32(/* id 1, wireType 2 =*/10).string(keys[i]);
                    $root.p2p.Tag.encode(message.tags[keys[i]], writer.uint32(/* id 2, wireType 2 =*/18).fork(), _depth + 1).ldelim().ldelim();
                }
            if (message.manifests != null && message.manifests.length)
                for (let i = 0; i < message.manifests.length; ++i)
                    $root.album.Manifest.encode(message.manifests[i], writer.uint32(/* id 20, wireType 2 =*/162).fork(), _depth + 1).ldelim();
            if (message.publishedTimestamp != null && $Object.hasOwnProperty.call(message, "publishedTimestamp") && !$Object.is(message.publishedTimestamp, 0))
                writer.uint32(/* id 41, wireType 1 =*/329).double(message.publishedTimestamp);
            if (message.giftAdvertisement != null && $Object.hasOwnProperty.call(message, "giftAdvertisement"))
                $root.p2p.SourceAdvertisementConfig.encode(message.giftAdvertisement, writer.uint32(/* id 55, wireType 2 =*/442).fork(), _depth + 1).ldelim();
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified Source message, length delimited. Does not implicitly {@link p2p.Source.verify|verify} messages.
         * @function encodeDelimited
         * @memberof p2p.Source
         * @static
         * @param {p2p.Source.$Properties} message Source message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Source.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a Source message from the specified reader or buffer.
         * @function decode
         * @memberof p2p.Source
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {p2p.Source & p2p.Source.$Shape} Source
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Source.decode = function (reader, length, _end, _depth, _target) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $Reader.recursionLimit)
                throw $Error("max depth exceeded");
            let end, message, key, value;
            if (length === $undefined)
                end = reader.len;
            else {
                end = reader.pos + length;
                if (end > reader.len)
                    throw $RangeError("index out of range");
                length = reader.len;
                reader.len = end;
            }
            message = _target || new $root.p2p.Source();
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
                            message.name = value;
                        else
                            delete message.name;
                        continue;
                    }
                case 2: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.description = value;
                        else
                            delete message.description;
                        continue;
                    }
                case 4: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.publisherName = value;
                        else
                            delete message.publisherName;
                        continue;
                    }
                case 20: {
                        if (wireType !== 2)
                            break;
                        if (!(message.manifests && message.manifests.length))
                            message.manifests = [];
                        message.manifests.push($root.album.Manifest.decode(reader, reader.size(), $undefined, _depth + 1));
                        continue;
                    }
                case 7: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.bytes()).length)
                            message.iconBytes = value;
                        else
                            delete message.iconBytes;
                        continue;
                    }
                case 5: {
                        if (wireType === 2) {
                            if (!(message.tagIds && message.tagIds.length))
                                message.tagIds = [];
                            reader.int32s(message.tagIds);
                            continue;
                        }
                        if (wireType !== 0)
                            break;
                        if (!(message.tagIds && message.tagIds.length))
                            message.tagIds = [];
                        message.tagIds.push(reader.int32());
                        continue;
                    }
                case 9: {
                        if (wireType !== 2)
                            break;
                        if (message.tags === $util.emptyObject)
                            message.tags = {};
                        let end2 = reader.size() + reader.pos;
                        if (end2 > reader.len)
                            throw $RangeError("index out of range");
                        reader.len = end2;
                        key = "";
                        value = null;
                        while (reader.pos < end2) {
                            let tag2 = reader.tag();
                            wireType = tag2 & 7;
                            switch (tag2 >>>= 3) {
                            case 1:
                                if (wireType !== 2)
                                    break;
                                key = reader.stringVerify();
                                continue;
                            case 2:
                                if (wireType !== 2)
                                    break;
                                value = $root.p2p.Tag.decode(reader, reader.size(), $undefined, _depth + 1, value);
                                continue;
                            }
                            reader.skipType(wireType, _depth, tag2);
                        }
                        if (reader.pos !== end2)
                            throw $RangeError("index out of range");
                        reader.len = end;
                        if (key === "__proto__")
                            $util.makeProp(message.tags, key);
                        message.tags[key] = value || new $root.p2p.Tag();
                        continue;
                    }
                case 6: {
                        if (wireType !== 2)
                            break;
                        if (!(message.filters && message.filters.length))
                            message.filters = [];
                        message.filters.push($root.album.Filter.decode(reader, reader.size(), $undefined, _depth + 1));
                        continue;
                    }
                case 55: {
                        if (wireType !== 2)
                            break;
                        message.giftAdvertisement = $root.p2p.SourceAdvertisementConfig.decode(reader, reader.size(), $undefined, _depth + 1, message.giftAdvertisement);
                        continue;
                    }
                case 41: {
                        if (wireType !== 1)
                            break;
                        if (!$Object.is(value = reader.double(), 0))
                            message.publishedTimestamp = value;
                        else
                            delete message.publishedTimestamp;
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
         * Decodes a Source message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof p2p.Source
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {p2p.Source & p2p.Source.$Shape} Source
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Source.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a Source message.
         * @function verify
         * @memberof p2p.Source
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Source.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                if (!$util.isString(message.name))
                    return "name: string expected";
            if (message.description != null && $Object.hasOwnProperty.call(message, "description"))
                if (!$util.isString(message.description))
                    return "description: string expected";
            if (message.publisherName != null && $Object.hasOwnProperty.call(message, "publisherName"))
                if (!$util.isString(message.publisherName))
                    return "publisherName: string expected";
            if (message.manifests != null && $Object.hasOwnProperty.call(message, "manifests")) {
                if (!$Array.isArray(message.manifests))
                    return "manifests: array expected";
                for (let i = 0; i < message.manifests.length; ++i) {
                    let error = $root.album.Manifest.verify(message.manifests[i], _depth + 1);
                    if (error)
                        return "manifests." + error;
                }
            }
            if (message.iconBytes != null && $Object.hasOwnProperty.call(message, "iconBytes"))
                if (!(message.iconBytes && typeof message.iconBytes.length === "number" || $util.isString(message.iconBytes)))
                    return "iconBytes: buffer expected";
            if (message.tagIds != null && $Object.hasOwnProperty.call(message, "tagIds")) {
                if (!$Array.isArray(message.tagIds))
                    return "tagIds: array expected";
                for (let i = 0; i < message.tagIds.length; ++i)
                    if (!$util.isInteger(message.tagIds[i]))
                        return "tagIds: integer[] expected";
            }
            if (message.tags != null && $Object.hasOwnProperty.call(message, "tags")) {
                if (!$util.isObject(message.tags))
                    return "tags: object expected";
                let key = $Object.keys(message.tags);
                for (let i = 0; i < key.length; ++i) {
                    let error = $root.p2p.Tag.verify(message.tags[key[i]], _depth + 1);
                    if (error)
                        return "tags." + error;
                }
            }
            if (message.filters != null && $Object.hasOwnProperty.call(message, "filters")) {
                if (!$Array.isArray(message.filters))
                    return "filters: array expected";
                for (let i = 0; i < message.filters.length; ++i) {
                    let error = $root.album.Filter.verify(message.filters[i], _depth + 1);
                    if (error)
                        return "filters." + error;
                }
            }
            if (message.giftAdvertisement != null && $Object.hasOwnProperty.call(message, "giftAdvertisement")) {
                let error = $root.p2p.SourceAdvertisementConfig.verify(message.giftAdvertisement, _depth + 1);
                if (error)
                    return "giftAdvertisement." + error;
            }
            if (message.publishedTimestamp != null && $Object.hasOwnProperty.call(message, "publishedTimestamp"))
                if (typeof message.publishedTimestamp !== "number")
                    return "publishedTimestamp: number expected";
            return null;
        };

        /**
         * Creates a Source message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof p2p.Source
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {p2p.Source} Source
         */
        Source.fromObject = function (object, _depth) {
            if (object instanceof $root.p2p.Source)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".p2p.Source: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.p2p.Source();
            if (object.name != null)
                if (typeof object.name !== "string" || object.name.length)
                    message.name = $String(object.name);
            if (object.description != null)
                if (typeof object.description !== "string" || object.description.length)
                    message.description = $String(object.description);
            if (object.publisherName != null)
                if (typeof object.publisherName !== "string" || object.publisherName.length)
                    message.publisherName = $String(object.publisherName);
            if (object.manifests) {
                if (!$Array.isArray(object.manifests))
                    throw $TypeError(".p2p.Source.manifests: array expected");
                message.manifests = $Array(object.manifests.length);
                for (let i = 0; i < object.manifests.length; ++i) {
                    if (!$util.isObject(object.manifests[i]))
                        throw $TypeError(".p2p.Source.manifests: object expected");
                    message.manifests[i] = $root.album.Manifest.fromObject(object.manifests[i], _depth + 1);
                }
            }
            if (object.iconBytes != null)
                if (object.iconBytes.length)
                    if (typeof object.iconBytes === "string")
                        $util.base64.decode(object.iconBytes, message.iconBytes = $util.newBuffer($util.base64.length(object.iconBytes)), 0);
                    else if (object.iconBytes.length >= 0)
                        message.iconBytes = object.iconBytes;
            if (object.tagIds) {
                if (!$Array.isArray(object.tagIds))
                    throw $TypeError(".p2p.Source.tagIds: array expected");
                message.tagIds = $Array(object.tagIds.length);
                for (let i = 0; i < object.tagIds.length; ++i)
                    message.tagIds[i] = object.tagIds[i] | 0;
            }
            if (object.tags) {
                if (!$util.isObject(object.tags))
                    throw $TypeError(".p2p.Source.tags: object expected");
                message.tags = {};
                for (let keys = $Object.keys(object.tags), i = 0; i < keys.length; ++i) {
                    if (keys[i] === "__proto__")
                        $util.makeProp(message.tags, keys[i]);
                    if (!$util.isObject(object.tags[keys[i]]))
                        throw $TypeError(".p2p.Source.tags: object expected");
                    message.tags[keys[i]] = $root.p2p.Tag.fromObject(object.tags[keys[i]], _depth + 1);
                }
            }
            if (object.filters) {
                if (!$Array.isArray(object.filters))
                    throw $TypeError(".p2p.Source.filters: array expected");
                message.filters = $Array(object.filters.length);
                for (let i = 0; i < object.filters.length; ++i) {
                    if (!$util.isObject(object.filters[i]))
                        throw $TypeError(".p2p.Source.filters: object expected");
                    message.filters[i] = $root.album.Filter.fromObject(object.filters[i], _depth + 1);
                }
            }
            if (object.giftAdvertisement != null) {
                if (!$util.isObject(object.giftAdvertisement))
                    throw $TypeError(".p2p.Source.giftAdvertisement: object expected");
                message.giftAdvertisement = $root.p2p.SourceAdvertisementConfig.fromObject(object.giftAdvertisement, _depth + 1);
            }
            if (object.publishedTimestamp != null)
                if (!$Object.is($Number(object.publishedTimestamp), 0))
                    message.publishedTimestamp = $Number(object.publishedTimestamp);
            return message;
        };

        /**
         * Creates a plain object from a Source message. Also converts values to other types if specified.
         * @function toObject
         * @memberof p2p.Source
         * @static
         * @param {p2p.Source} message Source
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Source.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.arrays || options.defaults) {
                object.tagIds = [];
                object.filters = [];
                object.manifests = [];
            }
            if (options.objects || options.defaults)
                object.tags = {};
            if (options.defaults) {
                object.name = "";
                object.description = "";
                object.publisherName = "";
                if (options.bytes === $String)
                    object.iconBytes = "";
                else {
                    object.iconBytes = [];
                    if (options.bytes !== $Array)
                        object.iconBytes = $util.newBuffer(object.iconBytes);
                }
                object.publishedTimestamp = 0;
                object.giftAdvertisement = null;
            }
            if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                object.name = message.name;
            if (message.description != null && $Object.hasOwnProperty.call(message, "description"))
                object.description = message.description;
            if (message.publisherName != null && $Object.hasOwnProperty.call(message, "publisherName"))
                object.publisherName = message.publisherName;
            if (message.tagIds && message.tagIds.length) {
                object.tagIds = $Array(message.tagIds.length);
                for (let j = 0; j < message.tagIds.length; ++j)
                    object.tagIds[j] = message.tagIds[j];
            }
            if (message.filters && message.filters.length) {
                object.filters = $Array(message.filters.length);
                for (let j = 0; j < message.filters.length; ++j)
                    object.filters[j] = $root.album.Filter.toObject(message.filters[j], options, _depth + 1);
            }
            if (message.iconBytes != null && $Object.hasOwnProperty.call(message, "iconBytes"))
                object.iconBytes = options.bytes === $String ? $util.base64.encode(message.iconBytes, 0, message.iconBytes.length) : options.bytes === $Array ? $Array.prototype.slice.call(message.iconBytes) : message.iconBytes;
            let keys2;
            if (message.tags && (keys2 = $Object.keys(message.tags)).length) {
                object.tags = {};
                for (let j = 0; j < keys2.length; ++j) {
                    if (keys2[j] === "__proto__")
                        $util.makeProp(object.tags, keys2[j]);
                    object.tags[keys2[j]] = $root.p2p.Tag.toObject(message.tags[keys2[j]], options, _depth + 1);
                }
            }
            if (message.manifests && message.manifests.length) {
                object.manifests = $Array(message.manifests.length);
                for (let j = 0; j < message.manifests.length; ++j)
                    object.manifests[j] = $root.album.Manifest.toObject(message.manifests[j], options, _depth + 1);
            }
            if (message.publishedTimestamp != null && $Object.hasOwnProperty.call(message, "publishedTimestamp"))
                object.publishedTimestamp = options.json && !$isFinite(message.publishedTimestamp) ? $String(message.publishedTimestamp) : message.publishedTimestamp;
            if (message.giftAdvertisement != null && $Object.hasOwnProperty.call(message, "giftAdvertisement"))
                object.giftAdvertisement = $root.p2p.SourceAdvertisementConfig.toObject(message.giftAdvertisement, options, _depth + 1);
            return object;
        };

        /**
         * Converts this Source to JSON.
         * @function toJSON
         * @memberof p2p.Source
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Source.prototype.toJSON = function() {
            return Source.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for Source
         * @function getTypeUrl
         * @memberof p2p.Source
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        Source.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/p2p.Source";
        };

        return Source;
    })();

    p2p.SourceAdvertisementConfig = (function() {

        /**
         * Properties of a SourceAdvertisementConfig.
         * @typedef {Object} p2p.SourceAdvertisementConfig.$Properties
         * @property {boolean|null} [enabled] SourceAdvertisementConfig enabled
         * @property {Array.<p2p.Advertisement.$Properties>|null} [advertisements] SourceAdvertisementConfig advertisements
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a SourceAdvertisementConfig.
         * @memberof p2p
         * @interface ISourceAdvertisementConfig
         * @augments p2p.SourceAdvertisementConfig.$Properties
         * @deprecated Use p2p.SourceAdvertisementConfig.$Properties instead.
         */

        /**
         * Shape of a SourceAdvertisementConfig.
         * @typedef {p2p.SourceAdvertisementConfig.$Properties} p2p.SourceAdvertisementConfig.$Shape
         */

        /**
         * Constructs a new SourceAdvertisementConfig.
         * @memberof p2p
         * @classdesc Represents a SourceAdvertisementConfig.
         * @constructor
         * @param {p2p.SourceAdvertisementConfig.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const SourceAdvertisementConfig = function (properties) {
            this.advertisements = [];
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * SourceAdvertisementConfig enabled.
         * @member {boolean} enabled
         * @memberof p2p.SourceAdvertisementConfig
         * @instance
         */
        SourceAdvertisementConfig.prototype.enabled = false;

        /**
         * SourceAdvertisementConfig advertisements.
         * @member {Array.<p2p.Advertisement.$Properties>} advertisements
         * @memberof p2p.SourceAdvertisementConfig
         * @instance
         */
        SourceAdvertisementConfig.prototype.advertisements = $util.emptyArray;

        /**
         * Creates a new SourceAdvertisementConfig instance using the specified properties.
         * @function create
         * @memberof p2p.SourceAdvertisementConfig
         * @static
         * @param {p2p.SourceAdvertisementConfig.$Properties=} [properties] Properties to set
         * @returns {p2p.SourceAdvertisementConfig} SourceAdvertisementConfig instance
         * @type {{
         *   (properties: p2p.SourceAdvertisementConfig.$Shape): p2p.SourceAdvertisementConfig & p2p.SourceAdvertisementConfig.$Shape;
         *   (properties?: p2p.SourceAdvertisementConfig.$Properties): p2p.SourceAdvertisementConfig;
         * }}
         */
        SourceAdvertisementConfig.create = function(properties) {
            return new SourceAdvertisementConfig(properties);
        };

        /**
         * Encodes the specified SourceAdvertisementConfig message. Does not implicitly {@link p2p.SourceAdvertisementConfig.verify|verify} messages.
         * @function encode
         * @memberof p2p.SourceAdvertisementConfig
         * @static
         * @param {p2p.SourceAdvertisementConfig.$Properties} message SourceAdvertisementConfig message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SourceAdvertisementConfig.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.enabled != null && $Object.hasOwnProperty.call(message, "enabled") && message.enabled !== false)
                writer.uint32(/* id 1, wireType 0 =*/8).bool(message.enabled);
            if (message.advertisements != null && message.advertisements.length)
                for (let i = 0; i < message.advertisements.length; ++i)
                    $root.p2p.Advertisement.encode(message.advertisements[i], writer.uint32(/* id 2, wireType 2 =*/18).fork(), _depth + 1).ldelim();
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified SourceAdvertisementConfig message, length delimited. Does not implicitly {@link p2p.SourceAdvertisementConfig.verify|verify} messages.
         * @function encodeDelimited
         * @memberof p2p.SourceAdvertisementConfig
         * @static
         * @param {p2p.SourceAdvertisementConfig.$Properties} message SourceAdvertisementConfig message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SourceAdvertisementConfig.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a SourceAdvertisementConfig message from the specified reader or buffer.
         * @function decode
         * @memberof p2p.SourceAdvertisementConfig
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {p2p.SourceAdvertisementConfig & p2p.SourceAdvertisementConfig.$Shape} SourceAdvertisementConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SourceAdvertisementConfig.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.p2p.SourceAdvertisementConfig();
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
                        if (wireType !== 0)
                            break;
                        if (value = reader.bool())
                            message.enabled = value;
                        else
                            delete message.enabled;
                        continue;
                    }
                case 2: {
                        if (wireType !== 2)
                            break;
                        if (!(message.advertisements && message.advertisements.length))
                            message.advertisements = [];
                        message.advertisements.push($root.p2p.Advertisement.decode(reader, reader.size(), $undefined, _depth + 1));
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
         * Decodes a SourceAdvertisementConfig message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof p2p.SourceAdvertisementConfig
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {p2p.SourceAdvertisementConfig & p2p.SourceAdvertisementConfig.$Shape} SourceAdvertisementConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SourceAdvertisementConfig.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a SourceAdvertisementConfig message.
         * @function verify
         * @memberof p2p.SourceAdvertisementConfig
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        SourceAdvertisementConfig.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.enabled != null && $Object.hasOwnProperty.call(message, "enabled"))
                if (typeof message.enabled !== "boolean")
                    return "enabled: boolean expected";
            if (message.advertisements != null && $Object.hasOwnProperty.call(message, "advertisements")) {
                if (!$Array.isArray(message.advertisements))
                    return "advertisements: array expected";
                for (let i = 0; i < message.advertisements.length; ++i) {
                    let error = $root.p2p.Advertisement.verify(message.advertisements[i], _depth + 1);
                    if (error)
                        return "advertisements." + error;
                }
            }
            return null;
        };

        /**
         * Creates a SourceAdvertisementConfig message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof p2p.SourceAdvertisementConfig
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {p2p.SourceAdvertisementConfig} SourceAdvertisementConfig
         */
        SourceAdvertisementConfig.fromObject = function (object, _depth) {
            if (object instanceof $root.p2p.SourceAdvertisementConfig)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".p2p.SourceAdvertisementConfig: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.p2p.SourceAdvertisementConfig();
            if (object.enabled != null)
                if (object.enabled)
                    message.enabled = $Boolean(object.enabled);
            if (object.advertisements) {
                if (!$Array.isArray(object.advertisements))
                    throw $TypeError(".p2p.SourceAdvertisementConfig.advertisements: array expected");
                message.advertisements = $Array(object.advertisements.length);
                for (let i = 0; i < object.advertisements.length; ++i) {
                    if (!$util.isObject(object.advertisements[i]))
                        throw $TypeError(".p2p.SourceAdvertisementConfig.advertisements: object expected");
                    message.advertisements[i] = $root.p2p.Advertisement.fromObject(object.advertisements[i], _depth + 1);
                }
            }
            return message;
        };

        /**
         * Creates a plain object from a SourceAdvertisementConfig message. Also converts values to other types if specified.
         * @function toObject
         * @memberof p2p.SourceAdvertisementConfig
         * @static
         * @param {p2p.SourceAdvertisementConfig} message SourceAdvertisementConfig
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        SourceAdvertisementConfig.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.arrays || options.defaults)
                object.advertisements = [];
            if (options.defaults)
                object.enabled = false;
            if (message.enabled != null && $Object.hasOwnProperty.call(message, "enabled"))
                object.enabled = message.enabled;
            if (message.advertisements && message.advertisements.length) {
                object.advertisements = $Array(message.advertisements.length);
                for (let j = 0; j < message.advertisements.length; ++j)
                    object.advertisements[j] = $root.p2p.Advertisement.toObject(message.advertisements[j], options, _depth + 1);
            }
            return object;
        };

        /**
         * Converts this SourceAdvertisementConfig to JSON.
         * @function toJSON
         * @memberof p2p.SourceAdvertisementConfig
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        SourceAdvertisementConfig.prototype.toJSON = function() {
            return SourceAdvertisementConfig.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for SourceAdvertisementConfig
         * @function getTypeUrl
         * @memberof p2p.SourceAdvertisementConfig
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        SourceAdvertisementConfig.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/p2p.SourceAdvertisementConfig";
        };

        return SourceAdvertisementConfig;
    })();

    p2p.Advertisement = (function() {

        /**
         * Properties of an Advertisement.
         * @typedef {Object} p2p.Advertisement.$Properties
         * @property {string|null} [url] Advertisement url
         * @property {number|null} [weight] Advertisement weight
         * @property {boolean|null} [r18] Advertisement r18
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of an Advertisement.
         * @memberof p2p
         * @interface IAdvertisement
         * @augments p2p.Advertisement.$Properties
         * @deprecated Use p2p.Advertisement.$Properties instead.
         */

        /**
         * Shape of an Advertisement.
         * @typedef {p2p.Advertisement.$Properties} p2p.Advertisement.$Shape
         */

        /**
         * Constructs a new Advertisement.
         * @memberof p2p
         * @classdesc Represents an Advertisement.
         * @constructor
         * @param {p2p.Advertisement.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const Advertisement = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * Advertisement url.
         * @member {string} url
         * @memberof p2p.Advertisement
         * @instance
         */
        Advertisement.prototype.url = "";

        /**
         * Advertisement weight.
         * @member {number} weight
         * @memberof p2p.Advertisement
         * @instance
         */
        Advertisement.prototype.weight = 0;

        /**
         * Advertisement r18.
         * @member {boolean} r18
         * @memberof p2p.Advertisement
         * @instance
         */
        Advertisement.prototype.r18 = false;

        /**
         * Creates a new Advertisement instance using the specified properties.
         * @function create
         * @memberof p2p.Advertisement
         * @static
         * @param {p2p.Advertisement.$Properties=} [properties] Properties to set
         * @returns {p2p.Advertisement} Advertisement instance
         * @type {{
         *   (properties: p2p.Advertisement.$Shape): p2p.Advertisement & p2p.Advertisement.$Shape;
         *   (properties?: p2p.Advertisement.$Properties): p2p.Advertisement;
         * }}
         */
        Advertisement.create = function(properties) {
            return new Advertisement(properties);
        };

        /**
         * Encodes the specified Advertisement message. Does not implicitly {@link p2p.Advertisement.verify|verify} messages.
         * @function encode
         * @memberof p2p.Advertisement
         * @static
         * @param {p2p.Advertisement.$Properties} message Advertisement message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Advertisement.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.url != null && $Object.hasOwnProperty.call(message, "url") && message.url !== "")
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.url);
            if (message.weight != null && $Object.hasOwnProperty.call(message, "weight") && message.weight !== 0)
                writer.uint32(/* id 2, wireType 0 =*/16).int32(message.weight);
            if (message.r18 != null && $Object.hasOwnProperty.call(message, "r18") && message.r18 !== false)
                writer.uint32(/* id 3, wireType 0 =*/24).bool(message.r18);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified Advertisement message, length delimited. Does not implicitly {@link p2p.Advertisement.verify|verify} messages.
         * @function encodeDelimited
         * @memberof p2p.Advertisement
         * @static
         * @param {p2p.Advertisement.$Properties} message Advertisement message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Advertisement.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes an Advertisement message from the specified reader or buffer.
         * @function decode
         * @memberof p2p.Advertisement
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {p2p.Advertisement & p2p.Advertisement.$Shape} Advertisement
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Advertisement.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.p2p.Advertisement();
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
                            message.url = value;
                        else
                            delete message.url;
                        continue;
                    }
                case 2: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.weight = value;
                        else
                            delete message.weight;
                        continue;
                    }
                case 3: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.bool())
                            message.r18 = value;
                        else
                            delete message.r18;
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
         * Decodes an Advertisement message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof p2p.Advertisement
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {p2p.Advertisement & p2p.Advertisement.$Shape} Advertisement
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Advertisement.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies an Advertisement message.
         * @function verify
         * @memberof p2p.Advertisement
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Advertisement.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.url != null && $Object.hasOwnProperty.call(message, "url"))
                if (!$util.isString(message.url))
                    return "url: string expected";
            if (message.weight != null && $Object.hasOwnProperty.call(message, "weight"))
                if (!$util.isInteger(message.weight))
                    return "weight: integer expected";
            if (message.r18 != null && $Object.hasOwnProperty.call(message, "r18"))
                if (typeof message.r18 !== "boolean")
                    return "r18: boolean expected";
            return null;
        };

        /**
         * Creates an Advertisement message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof p2p.Advertisement
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {p2p.Advertisement} Advertisement
         */
        Advertisement.fromObject = function (object, _depth) {
            if (object instanceof $root.p2p.Advertisement)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".p2p.Advertisement: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.p2p.Advertisement();
            if (object.url != null)
                if (typeof object.url !== "string" || object.url.length)
                    message.url = $String(object.url);
            if (object.weight != null)
                if ($Number(object.weight) !== 0)
                    message.weight = object.weight | 0;
            if (object.r18 != null)
                if (object.r18)
                    message.r18 = $Boolean(object.r18);
            return message;
        };

        /**
         * Creates a plain object from an Advertisement message. Also converts values to other types if specified.
         * @function toObject
         * @memberof p2p.Advertisement
         * @static
         * @param {p2p.Advertisement} message Advertisement
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Advertisement.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.url = "";
                object.weight = 0;
                object.r18 = false;
            }
            if (message.url != null && $Object.hasOwnProperty.call(message, "url"))
                object.url = message.url;
            if (message.weight != null && $Object.hasOwnProperty.call(message, "weight"))
                object.weight = message.weight;
            if (message.r18 != null && $Object.hasOwnProperty.call(message, "r18"))
                object.r18 = message.r18;
            return object;
        };

        /**
         * Converts this Advertisement to JSON.
         * @function toJSON
         * @memberof p2p.Advertisement
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Advertisement.prototype.toJSON = function() {
            return Advertisement.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for Advertisement
         * @function getTypeUrl
         * @memberof p2p.Advertisement
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        Advertisement.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/p2p.Advertisement";
        };

        return Advertisement;
    })();

    p2p.Tag = (function() {

        /**
         * Properties of a Tag.
         * @typedef {Object} p2p.Tag.$Properties
         * @property {Object.<string,string>|null} [l10nName] Tag l10nName
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a Tag.
         * @memberof p2p
         * @interface ITag
         * @augments p2p.Tag.$Properties
         * @deprecated Use p2p.Tag.$Properties instead.
         */

        /**
         * Shape of a Tag.
         * @typedef {p2p.Tag.$Properties} p2p.Tag.$Shape
         */

        /**
         * Constructs a new Tag.
         * @memberof p2p
         * @classdesc Represents a Tag.
         * @constructor
         * @param {p2p.Tag.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const Tag = function (properties) {
            this.l10nName = {};
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * Tag l10nName.
         * @member {Object.<string,string>} l10nName
         * @memberof p2p.Tag
         * @instance
         */
        Tag.prototype.l10nName = $util.emptyObject;

        /**
         * Creates a new Tag instance using the specified properties.
         * @function create
         * @memberof p2p.Tag
         * @static
         * @param {p2p.Tag.$Properties=} [properties] Properties to set
         * @returns {p2p.Tag} Tag instance
         * @type {{
         *   (properties: p2p.Tag.$Shape): p2p.Tag & p2p.Tag.$Shape;
         *   (properties?: p2p.Tag.$Properties): p2p.Tag;
         * }}
         */
        Tag.create = function(properties) {
            return new Tag(properties);
        };

        /**
         * Encodes the specified Tag message. Does not implicitly {@link p2p.Tag.verify|verify} messages.
         * @function encode
         * @memberof p2p.Tag
         * @static
         * @param {p2p.Tag.$Properties} message Tag message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Tag.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.l10nName != null && $Object.hasOwnProperty.call(message, "l10nName"))
                for (let keys = $Object.keys(message.l10nName), i = 0; i < keys.length; ++i)
                    writer.uint32(/* id 1, wireType 2 =*/10).fork().uint32(/* id 1, wireType 0 =*/8).int32(keys[i]).uint32(/* id 2, wireType 2 =*/18).string(message.l10nName[keys[i]]).ldelim();
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified Tag message, length delimited. Does not implicitly {@link p2p.Tag.verify|verify} messages.
         * @function encodeDelimited
         * @memberof p2p.Tag
         * @static
         * @param {p2p.Tag.$Properties} message Tag message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Tag.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a Tag message from the specified reader or buffer.
         * @function decode
         * @memberof p2p.Tag
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {p2p.Tag & p2p.Tag.$Shape} Tag
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Tag.decode = function (reader, length, _end, _depth, _target) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $Reader.recursionLimit)
                throw $Error("max depth exceeded");
            let end, message, key, value;
            if (length === $undefined)
                end = reader.len;
            else {
                end = reader.pos + length;
                if (end > reader.len)
                    throw $RangeError("index out of range");
                length = reader.len;
                reader.len = end;
            }
            message = _target || new $root.p2p.Tag();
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
                        if (message.l10nName === $util.emptyObject)
                            message.l10nName = {};
                        let end2 = reader.size() + reader.pos;
                        if (end2 > reader.len)
                            throw $RangeError("index out of range");
                        reader.len = end2;
                        key = 0;
                        value = "";
                        while (reader.pos < end2) {
                            let tag2 = reader.tag();
                            wireType = tag2 & 7;
                            switch (tag2 >>>= 3) {
                            case 1:
                                if (wireType !== 0)
                                    break;
                                key = reader.int32();
                                continue;
                            case 2:
                                if (wireType !== 2)
                                    break;
                                value = reader.stringVerify();
                                continue;
                            }
                            reader.skipType(wireType, _depth, tag2);
                        }
                        if (reader.pos !== end2)
                            throw $RangeError("index out of range");
                        reader.len = end;
                        message.l10nName[key] = value;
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
         * Decodes a Tag message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof p2p.Tag
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {p2p.Tag & p2p.Tag.$Shape} Tag
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Tag.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a Tag message.
         * @function verify
         * @memberof p2p.Tag
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Tag.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.l10nName != null && $Object.hasOwnProperty.call(message, "l10nName")) {
                if (!$util.isObject(message.l10nName))
                    return "l10nName: object expected";
                let key = $Object.keys(message.l10nName);
                for (let i = 0; i < key.length; ++i) {
                    if (!$util.key32Re.test(key[i]))
                        return "l10nName: integer key{k:int32} expected";
                    if (!$util.isString(message.l10nName[key[i]]))
                        return "l10nName: string{k:int32} expected";
                }
            }
            return null;
        };

        /**
         * Creates a Tag message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof p2p.Tag
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {p2p.Tag} Tag
         */
        Tag.fromObject = function (object, _depth) {
            if (object instanceof $root.p2p.Tag)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".p2p.Tag: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.p2p.Tag();
            if (object.l10nName) {
                if (!$util.isObject(object.l10nName))
                    throw $TypeError(".p2p.Tag.l10nName: object expected");
                message.l10nName = {};
                for (let keys = $Object.keys(object.l10nName), i = 0; i < keys.length; ++i) {
                    if (keys[i] === "__proto__")
                        $util.makeProp(message.l10nName, keys[i]);
                    message.l10nName[keys[i]] = $String(object.l10nName[keys[i]]);
                }
            }
            return message;
        };

        /**
         * Creates a plain object from a Tag message. Also converts values to other types if specified.
         * @function toObject
         * @memberof p2p.Tag
         * @static
         * @param {p2p.Tag} message Tag
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Tag.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.objects || options.defaults)
                object.l10nName = {};
            let keys2;
            if (message.l10nName && (keys2 = $Object.keys(message.l10nName)).length) {
                object.l10nName = {};
                for (let j = 0; j < keys2.length; ++j) {
                    if (keys2[j] === "__proto__")
                        $util.makeProp(object.l10nName, keys2[j]);
                    object.l10nName[keys2[j]] = message.l10nName[keys2[j]];
                }
            }
            return object;
        };

        /**
         * Converts this Tag to JSON.
         * @function toJSON
         * @memberof p2p.Tag
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Tag.prototype.toJSON = function() {
            return Tag.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for Tag
         * @function getTypeUrl
         * @memberof p2p.Tag
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        Tag.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/p2p.Tag";
        };

        return Tag;
    })();

    return p2p;
})();

export const album = $root.album = (() => {

    /**
     * Namespace album.
     * @exports album
     * @namespace
     */
    const album = {};

    album.Filter = (function() {

        /**
         * Properties of a Filter.
         * @typedef {Object} album.Filter.$Properties
         * @property {string|null} [name] Filter name
         * @property {string|null} [identity] Filter identity
         * @property {string|null} [code] Filter code
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a Filter.
         * @memberof album
         * @interface IFilter
         * @augments album.Filter.$Properties
         * @deprecated Use album.Filter.$Properties instead.
         */

        /**
         * Shape of a Filter.
         * @typedef {album.Filter.$Properties} album.Filter.$Shape
         */

        /**
         * Constructs a new Filter.
         * @memberof album
         * @classdesc Represents a Filter.
         * @constructor
         * @param {album.Filter.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const Filter = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * Filter name.
         * @member {string} name
         * @memberof album.Filter
         * @instance
         */
        Filter.prototype.name = "";

        /**
         * Filter identity.
         * @member {string} identity
         * @memberof album.Filter
         * @instance
         */
        Filter.prototype.identity = "";

        /**
         * Filter code.
         * @member {string} code
         * @memberof album.Filter
         * @instance
         */
        Filter.prototype.code = "";

        /**
         * Creates a new Filter instance using the specified properties.
         * @function create
         * @memberof album.Filter
         * @static
         * @param {album.Filter.$Properties=} [properties] Properties to set
         * @returns {album.Filter} Filter instance
         * @type {{
         *   (properties: album.Filter.$Shape): album.Filter & album.Filter.$Shape;
         *   (properties?: album.Filter.$Properties): album.Filter;
         * }}
         */
        Filter.create = function(properties) {
            return new Filter(properties);
        };

        /**
         * Encodes the specified Filter message. Does not implicitly {@link album.Filter.verify|verify} messages.
         * @function encode
         * @memberof album.Filter
         * @static
         * @param {album.Filter.$Properties} message Filter message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Filter.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.name != null && $Object.hasOwnProperty.call(message, "name") && message.name !== "")
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.name);
            if (message.identity != null && $Object.hasOwnProperty.call(message, "identity") && message.identity !== "")
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.identity);
            if (message.code != null && $Object.hasOwnProperty.call(message, "code") && message.code !== "")
                writer.uint32(/* id 3, wireType 2 =*/26).string(message.code);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified Filter message, length delimited. Does not implicitly {@link album.Filter.verify|verify} messages.
         * @function encodeDelimited
         * @memberof album.Filter
         * @static
         * @param {album.Filter.$Properties} message Filter message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Filter.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a Filter message from the specified reader or buffer.
         * @function decode
         * @memberof album.Filter
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {album.Filter & album.Filter.$Shape} Filter
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Filter.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.album.Filter();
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
                            message.name = value;
                        else
                            delete message.name;
                        continue;
                    }
                case 2: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.identity = value;
                        else
                            delete message.identity;
                        continue;
                    }
                case 3: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.code = value;
                        else
                            delete message.code;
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
         * Decodes a Filter message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof album.Filter
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {album.Filter & album.Filter.$Shape} Filter
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Filter.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a Filter message.
         * @function verify
         * @memberof album.Filter
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Filter.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                if (!$util.isString(message.name))
                    return "name: string expected";
            if (message.identity != null && $Object.hasOwnProperty.call(message, "identity"))
                if (!$util.isString(message.identity))
                    return "identity: string expected";
            if (message.code != null && $Object.hasOwnProperty.call(message, "code"))
                if (!$util.isString(message.code))
                    return "code: string expected";
            return null;
        };

        /**
         * Creates a Filter message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof album.Filter
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {album.Filter} Filter
         */
        Filter.fromObject = function (object, _depth) {
            if (object instanceof $root.album.Filter)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".album.Filter: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.album.Filter();
            if (object.name != null)
                if (typeof object.name !== "string" || object.name.length)
                    message.name = $String(object.name);
            if (object.identity != null)
                if (typeof object.identity !== "string" || object.identity.length)
                    message.identity = $String(object.identity);
            if (object.code != null)
                if (typeof object.code !== "string" || object.code.length)
                    message.code = $String(object.code);
            return message;
        };

        /**
         * Creates a plain object from a Filter message. Also converts values to other types if specified.
         * @function toObject
         * @memberof album.Filter
         * @static
         * @param {album.Filter} message Filter
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Filter.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.name = "";
                object.identity = "";
                object.code = "";
            }
            if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                object.name = message.name;
            if (message.identity != null && $Object.hasOwnProperty.call(message, "identity"))
                object.identity = message.identity;
            if (message.code != null && $Object.hasOwnProperty.call(message, "code"))
                object.code = message.code;
            return object;
        };

        /**
         * Converts this Filter to JSON.
         * @function toJSON
         * @memberof album.Filter
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Filter.prototype.toJSON = function() {
            return Filter.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for Filter
         * @function getTypeUrl
         * @memberof album.Filter
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        Filter.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/album.Filter";
        };

        return Filter;
    })();

    album.Manifest = (function() {

        /**
         * Properties of a Manifest.
         * @typedef {Object} album.Manifest.$Properties
         * @property {string|null} [sourceAddress] Manifest sourceAddress
         * @property {string|null} [metaIpfsHash] Manifest metaIpfsHash
         * @property {string|null} [extendIpfsHash] Manifest extendIpfsHash
         * @property {number|null} [albumNum] Manifest albumNum
         * @property {number|null} [sceneNum] Manifest sceneNum
         * @property {number|Long|null} [size] Manifest size
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a Manifest.
         * @memberof album
         * @interface IManifest
         * @augments album.Manifest.$Properties
         * @deprecated Use album.Manifest.$Properties instead.
         */

        /**
         * Shape of a Manifest.
         * @typedef {album.Manifest.$Properties} album.Manifest.$Shape
         */

        /**
         * Constructs a new Manifest.
         * @memberof album
         * @classdesc Represents a Manifest.
         * @constructor
         * @param {album.Manifest.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const Manifest = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * Manifest sourceAddress.
         * @member {string} sourceAddress
         * @memberof album.Manifest
         * @instance
         */
        Manifest.prototype.sourceAddress = "";

        /**
         * Manifest metaIpfsHash.
         * @member {string} metaIpfsHash
         * @memberof album.Manifest
         * @instance
         */
        Manifest.prototype.metaIpfsHash = "";

        /**
         * Manifest extendIpfsHash.
         * @member {string} extendIpfsHash
         * @memberof album.Manifest
         * @instance
         */
        Manifest.prototype.extendIpfsHash = "";

        /**
         * Manifest albumNum.
         * @member {number} albumNum
         * @memberof album.Manifest
         * @instance
         */
        Manifest.prototype.albumNum = 0;

        /**
         * Manifest sceneNum.
         * @member {number} sceneNum
         * @memberof album.Manifest
         * @instance
         */
        Manifest.prototype.sceneNum = 0;

        /**
         * Manifest size.
         * @member {number|Long} size
         * @memberof album.Manifest
         * @instance
         */
        Manifest.prototype.size = $util.Long ? $util.Long.fromBits(0,0,false) : 0;

        /**
         * Creates a new Manifest instance using the specified properties.
         * @function create
         * @memberof album.Manifest
         * @static
         * @param {album.Manifest.$Properties=} [properties] Properties to set
         * @returns {album.Manifest} Manifest instance
         * @type {{
         *   (properties: album.Manifest.$Shape): album.Manifest & album.Manifest.$Shape;
         *   (properties?: album.Manifest.$Properties): album.Manifest;
         * }}
         */
        Manifest.create = function(properties) {
            return new Manifest(properties);
        };

        /**
         * Encodes the specified Manifest message. Does not implicitly {@link album.Manifest.verify|verify} messages.
         * @function encode
         * @memberof album.Manifest
         * @static
         * @param {album.Manifest.$Properties} message Manifest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Manifest.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.sourceAddress != null && $Object.hasOwnProperty.call(message, "sourceAddress") && message.sourceAddress !== "")
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.sourceAddress);
            if (message.metaIpfsHash != null && $Object.hasOwnProperty.call(message, "metaIpfsHash") && message.metaIpfsHash !== "")
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.metaIpfsHash);
            if (message.extendIpfsHash != null && $Object.hasOwnProperty.call(message, "extendIpfsHash") && message.extendIpfsHash !== "")
                writer.uint32(/* id 3, wireType 2 =*/26).string(message.extendIpfsHash);
            if (message.albumNum != null && $Object.hasOwnProperty.call(message, "albumNum") && message.albumNum !== 0)
                writer.uint32(/* id 20, wireType 0 =*/160).int32(message.albumNum);
            if (message.sceneNum != null && $Object.hasOwnProperty.call(message, "sceneNum") && message.sceneNum !== 0)
                writer.uint32(/* id 21, wireType 0 =*/168).int32(message.sceneNum);
            if (message.size != null && $Object.hasOwnProperty.call(message, "size") && (typeof message.size === "object" ? message.size.low || message.size.high : message.size !== 0))
                writer.uint32(/* id 30, wireType 0 =*/240).int64(message.size);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified Manifest message, length delimited. Does not implicitly {@link album.Manifest.verify|verify} messages.
         * @function encodeDelimited
         * @memberof album.Manifest
         * @static
         * @param {album.Manifest.$Properties} message Manifest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Manifest.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a Manifest message from the specified reader or buffer.
         * @function decode
         * @memberof album.Manifest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {album.Manifest & album.Manifest.$Shape} Manifest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Manifest.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.album.Manifest();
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
                            message.sourceAddress = value;
                        else
                            delete message.sourceAddress;
                        continue;
                    }
                case 2: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.metaIpfsHash = value;
                        else
                            delete message.metaIpfsHash;
                        continue;
                    }
                case 3: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.extendIpfsHash = value;
                        else
                            delete message.extendIpfsHash;
                        continue;
                    }
                case 20: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.albumNum = value;
                        else
                            delete message.albumNum;
                        continue;
                    }
                case 21: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.sceneNum = value;
                        else
                            delete message.sceneNum;
                        continue;
                    }
                case 30: {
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
         * Decodes a Manifest message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof album.Manifest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {album.Manifest & album.Manifest.$Shape} Manifest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Manifest.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a Manifest message.
         * @function verify
         * @memberof album.Manifest
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Manifest.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.sourceAddress != null && $Object.hasOwnProperty.call(message, "sourceAddress"))
                if (!$util.isString(message.sourceAddress))
                    return "sourceAddress: string expected";
            if (message.metaIpfsHash != null && $Object.hasOwnProperty.call(message, "metaIpfsHash"))
                if (!$util.isString(message.metaIpfsHash))
                    return "metaIpfsHash: string expected";
            if (message.extendIpfsHash != null && $Object.hasOwnProperty.call(message, "extendIpfsHash"))
                if (!$util.isString(message.extendIpfsHash))
                    return "extendIpfsHash: string expected";
            if (message.albumNum != null && $Object.hasOwnProperty.call(message, "albumNum"))
                if (!$util.isInteger(message.albumNum))
                    return "albumNum: integer expected";
            if (message.sceneNum != null && $Object.hasOwnProperty.call(message, "sceneNum"))
                if (!$util.isInteger(message.sceneNum))
                    return "sceneNum: integer expected";
            if (message.size != null && $Object.hasOwnProperty.call(message, "size"))
                if (!$util.isInteger(message.size) && !(message.size && $util.isInteger(message.size.low) && $util.isInteger(message.size.high)))
                    return "size: integer|Long expected";
            return null;
        };

        /**
         * Creates a Manifest message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof album.Manifest
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {album.Manifest} Manifest
         */
        Manifest.fromObject = function (object, _depth) {
            if (object instanceof $root.album.Manifest)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".album.Manifest: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.album.Manifest();
            if (object.sourceAddress != null)
                if (typeof object.sourceAddress !== "string" || object.sourceAddress.length)
                    message.sourceAddress = $String(object.sourceAddress);
            if (object.metaIpfsHash != null)
                if (typeof object.metaIpfsHash !== "string" || object.metaIpfsHash.length)
                    message.metaIpfsHash = $String(object.metaIpfsHash);
            if (object.extendIpfsHash != null)
                if (typeof object.extendIpfsHash !== "string" || object.extendIpfsHash.length)
                    message.extendIpfsHash = $String(object.extendIpfsHash);
            if (object.albumNum != null)
                if ($Number(object.albumNum) !== 0)
                    message.albumNum = object.albumNum | 0;
            if (object.sceneNum != null)
                if ($Number(object.sceneNum) !== 0)
                    message.sceneNum = object.sceneNum | 0;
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
         * Creates a plain object from a Manifest message. Also converts values to other types if specified.
         * @function toObject
         * @memberof album.Manifest
         * @static
         * @param {album.Manifest} message Manifest
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Manifest.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.sourceAddress = "";
                object.metaIpfsHash = "";
                object.extendIpfsHash = "";
                object.albumNum = 0;
                object.sceneNum = 0;
                if ($util.Long) {
                    let long = new $util.Long(0, 0, false);
                    object.size = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                } else
                    object.size = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
            }
            if (message.sourceAddress != null && $Object.hasOwnProperty.call(message, "sourceAddress"))
                object.sourceAddress = message.sourceAddress;
            if (message.metaIpfsHash != null && $Object.hasOwnProperty.call(message, "metaIpfsHash"))
                object.metaIpfsHash = message.metaIpfsHash;
            if (message.extendIpfsHash != null && $Object.hasOwnProperty.call(message, "extendIpfsHash"))
                object.extendIpfsHash = message.extendIpfsHash;
            if (message.albumNum != null && $Object.hasOwnProperty.call(message, "albumNum"))
                object.albumNum = message.albumNum;
            if (message.sceneNum != null && $Object.hasOwnProperty.call(message, "sceneNum"))
                object.sceneNum = message.sceneNum;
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
         * Converts this Manifest to JSON.
         * @function toJSON
         * @memberof album.Manifest
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Manifest.prototype.toJSON = function() {
            return Manifest.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for Manifest
         * @function getTypeUrl
         * @memberof album.Manifest
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        Manifest.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/album.Manifest";
        };

        return Manifest;
    })();

    album.AlbumMetaList = (function() {

        /**
         * Properties of an AlbumMetaList.
         * @typedef {Object} album.AlbumMetaList.$Properties
         * @property {Array.<album.AlbumMeta.$Properties>|null} [albums] AlbumMetaList albums
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of an AlbumMetaList.
         * @memberof album
         * @interface IAlbumMetaList
         * @augments album.AlbumMetaList.$Properties
         * @deprecated Use album.AlbumMetaList.$Properties instead.
         */

        /**
         * Shape of an AlbumMetaList.
         * @typedef {album.AlbumMetaList.$Properties} album.AlbumMetaList.$Shape
         */

        /**
         * Constructs a new AlbumMetaList.
         * @memberof album
         * @classdesc Represents an AlbumMetaList.
         * @constructor
         * @param {album.AlbumMetaList.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const AlbumMetaList = function (properties) {
            this.albums = [];
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * AlbumMetaList albums.
         * @member {Array.<album.AlbumMeta.$Properties>} albums
         * @memberof album.AlbumMetaList
         * @instance
         */
        AlbumMetaList.prototype.albums = $util.emptyArray;

        /**
         * Creates a new AlbumMetaList instance using the specified properties.
         * @function create
         * @memberof album.AlbumMetaList
         * @static
         * @param {album.AlbumMetaList.$Properties=} [properties] Properties to set
         * @returns {album.AlbumMetaList} AlbumMetaList instance
         * @type {{
         *   (properties: album.AlbumMetaList.$Shape): album.AlbumMetaList & album.AlbumMetaList.$Shape;
         *   (properties?: album.AlbumMetaList.$Properties): album.AlbumMetaList;
         * }}
         */
        AlbumMetaList.create = function(properties) {
            return new AlbumMetaList(properties);
        };

        /**
         * Encodes the specified AlbumMetaList message. Does not implicitly {@link album.AlbumMetaList.verify|verify} messages.
         * @function encode
         * @memberof album.AlbumMetaList
         * @static
         * @param {album.AlbumMetaList.$Properties} message AlbumMetaList message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        AlbumMetaList.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.albums != null && message.albums.length)
                for (let i = 0; i < message.albums.length; ++i)
                    $root.album.AlbumMeta.encode(message.albums[i], writer.uint32(/* id 1, wireType 2 =*/10).fork(), _depth + 1).ldelim();
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified AlbumMetaList message, length delimited. Does not implicitly {@link album.AlbumMetaList.verify|verify} messages.
         * @function encodeDelimited
         * @memberof album.AlbumMetaList
         * @static
         * @param {album.AlbumMetaList.$Properties} message AlbumMetaList message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        AlbumMetaList.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes an AlbumMetaList message from the specified reader or buffer.
         * @function decode
         * @memberof album.AlbumMetaList
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {album.AlbumMetaList & album.AlbumMetaList.$Shape} AlbumMetaList
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        AlbumMetaList.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.album.AlbumMetaList();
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
                        if (!(message.albums && message.albums.length))
                            message.albums = [];
                        message.albums.push($root.album.AlbumMeta.decode(reader, reader.size(), $undefined, _depth + 1));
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
         * Decodes an AlbumMetaList message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof album.AlbumMetaList
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {album.AlbumMetaList & album.AlbumMetaList.$Shape} AlbumMetaList
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        AlbumMetaList.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies an AlbumMetaList message.
         * @function verify
         * @memberof album.AlbumMetaList
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        AlbumMetaList.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.albums != null && $Object.hasOwnProperty.call(message, "albums")) {
                if (!$Array.isArray(message.albums))
                    return "albums: array expected";
                for (let i = 0; i < message.albums.length; ++i) {
                    let error = $root.album.AlbumMeta.verify(message.albums[i], _depth + 1);
                    if (error)
                        return "albums." + error;
                }
            }
            return null;
        };

        /**
         * Creates an AlbumMetaList message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof album.AlbumMetaList
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {album.AlbumMetaList} AlbumMetaList
         */
        AlbumMetaList.fromObject = function (object, _depth) {
            if (object instanceof $root.album.AlbumMetaList)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".album.AlbumMetaList: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.album.AlbumMetaList();
            if (object.albums) {
                if (!$Array.isArray(object.albums))
                    throw $TypeError(".album.AlbumMetaList.albums: array expected");
                message.albums = $Array(object.albums.length);
                for (let i = 0; i < object.albums.length; ++i) {
                    if (!$util.isObject(object.albums[i]))
                        throw $TypeError(".album.AlbumMetaList.albums: object expected");
                    message.albums[i] = $root.album.AlbumMeta.fromObject(object.albums[i], _depth + 1);
                }
            }
            return message;
        };

        /**
         * Creates a plain object from an AlbumMetaList message. Also converts values to other types if specified.
         * @function toObject
         * @memberof album.AlbumMetaList
         * @static
         * @param {album.AlbumMetaList} message AlbumMetaList
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        AlbumMetaList.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.arrays || options.defaults)
                object.albums = [];
            if (message.albums && message.albums.length) {
                object.albums = $Array(message.albums.length);
                for (let j = 0; j < message.albums.length; ++j)
                    object.albums[j] = $root.album.AlbumMeta.toObject(message.albums[j], options, _depth + 1);
            }
            return object;
        };

        /**
         * Converts this AlbumMetaList to JSON.
         * @function toJSON
         * @memberof album.AlbumMetaList
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        AlbumMetaList.prototype.toJSON = function() {
            return AlbumMetaList.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for AlbumMetaList
         * @function getTypeUrl
         * @memberof album.AlbumMetaList
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        AlbumMetaList.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/album.AlbumMetaList";
        };

        return AlbumMetaList;
    })();

    album.AlbumMeta = (function() {

        /**
         * Properties of an AlbumMeta.
         * @typedef {Object} album.AlbumMeta.$Properties
         * @property {Uint8Array|null} [publicKey] AlbumMeta publicKey
         * @property {string|null} [identity] AlbumMeta identity
         * @property {Uint8Array|null} [signature] AlbumMeta signature
         * @property {string|null} [ipfsHash] AlbumMeta ipfsHash
         * @property {Uint8Array|null} [ipfsHashSignature] AlbumMeta ipfsHashSignature
         * @property {number|null} [version] AlbumMeta version
         * @property {string|null} [name] AlbumMeta name
         * @property {number|null} [sceneNum] AlbumMeta sceneNum
         * @property {Array.<number>|null} [systemTagIds] AlbumMeta systemTagIds
         * @property {Array.<string>|null} [customTagKeys] AlbumMeta customTagKeys
         * @property {number|Long|null} [size] AlbumMeta size
         * @property {number|null} [baseRating] AlbumMeta baseRating
         * @property {number|null} [firstPublishedTimestamp] AlbumMeta firstPublishedTimestamp
         * @property {number|null} [publishedTimestamp] AlbumMeta publishedTimestamp
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of an AlbumMeta.
         * @memberof album
         * @interface IAlbumMeta
         * @augments album.AlbumMeta.$Properties
         * @deprecated Use album.AlbumMeta.$Properties instead.
         */

        /**
         * Shape of an AlbumMeta.
         * @typedef {album.AlbumMeta.$Properties} album.AlbumMeta.$Shape
         */

        /**
         * Constructs a new AlbumMeta.
         * @memberof album
         * @classdesc Represents an AlbumMeta.
         * @constructor
         * @param {album.AlbumMeta.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const AlbumMeta = function (properties) {
            this.systemTagIds = [];
            this.customTagKeys = [];
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * AlbumMeta publicKey.
         * @member {Uint8Array} publicKey
         * @memberof album.AlbumMeta
         * @instance
         */
        AlbumMeta.prototype.publicKey = $util.newBuffer([]);

        /**
         * AlbumMeta identity.
         * @member {string} identity
         * @memberof album.AlbumMeta
         * @instance
         */
        AlbumMeta.prototype.identity = "";

        /**
         * AlbumMeta signature.
         * @member {Uint8Array} signature
         * @memberof album.AlbumMeta
         * @instance
         */
        AlbumMeta.prototype.signature = $util.newBuffer([]);

        /**
         * AlbumMeta ipfsHash.
         * @member {string} ipfsHash
         * @memberof album.AlbumMeta
         * @instance
         */
        AlbumMeta.prototype.ipfsHash = "";

        /**
         * AlbumMeta ipfsHashSignature.
         * @member {Uint8Array} ipfsHashSignature
         * @memberof album.AlbumMeta
         * @instance
         */
        AlbumMeta.prototype.ipfsHashSignature = $util.newBuffer([]);

        /**
         * AlbumMeta version.
         * @member {number} version
         * @memberof album.AlbumMeta
         * @instance
         */
        AlbumMeta.prototype.version = 0;

        /**
         * AlbumMeta name.
         * @member {string} name
         * @memberof album.AlbumMeta
         * @instance
         */
        AlbumMeta.prototype.name = "";

        /**
         * AlbumMeta sceneNum.
         * @member {number} sceneNum
         * @memberof album.AlbumMeta
         * @instance
         */
        AlbumMeta.prototype.sceneNum = 0;

        /**
         * AlbumMeta systemTagIds.
         * @member {Array.<number>} systemTagIds
         * @memberof album.AlbumMeta
         * @instance
         */
        AlbumMeta.prototype.systemTagIds = $util.emptyArray;

        /**
         * AlbumMeta customTagKeys.
         * @member {Array.<string>} customTagKeys
         * @memberof album.AlbumMeta
         * @instance
         */
        AlbumMeta.prototype.customTagKeys = $util.emptyArray;

        /**
         * AlbumMeta size.
         * @member {number|Long} size
         * @memberof album.AlbumMeta
         * @instance
         */
        AlbumMeta.prototype.size = $util.Long ? $util.Long.fromBits(0,0,false) : 0;

        /**
         * AlbumMeta baseRating.
         * @member {number} baseRating
         * @memberof album.AlbumMeta
         * @instance
         */
        AlbumMeta.prototype.baseRating = 0;

        /**
         * AlbumMeta firstPublishedTimestamp.
         * @member {number} firstPublishedTimestamp
         * @memberof album.AlbumMeta
         * @instance
         */
        AlbumMeta.prototype.firstPublishedTimestamp = 0;

        /**
         * AlbumMeta publishedTimestamp.
         * @member {number} publishedTimestamp
         * @memberof album.AlbumMeta
         * @instance
         */
        AlbumMeta.prototype.publishedTimestamp = 0;

        /**
         * Creates a new AlbumMeta instance using the specified properties.
         * @function create
         * @memberof album.AlbumMeta
         * @static
         * @param {album.AlbumMeta.$Properties=} [properties] Properties to set
         * @returns {album.AlbumMeta} AlbumMeta instance
         * @type {{
         *   (properties: album.AlbumMeta.$Shape): album.AlbumMeta & album.AlbumMeta.$Shape;
         *   (properties?: album.AlbumMeta.$Properties): album.AlbumMeta;
         * }}
         */
        AlbumMeta.create = function(properties) {
            return new AlbumMeta(properties);
        };

        /**
         * Encodes the specified AlbumMeta message. Does not implicitly {@link album.AlbumMeta.verify|verify} messages.
         * @function encode
         * @memberof album.AlbumMeta
         * @static
         * @param {album.AlbumMeta.$Properties} message AlbumMeta message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        AlbumMeta.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.publicKey != null && $Object.hasOwnProperty.call(message, "publicKey") && message.publicKey.length)
                writer.uint32(/* id 1, wireType 2 =*/10).bytes(message.publicKey);
            if (message.identity != null && $Object.hasOwnProperty.call(message, "identity") && message.identity !== "")
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.identity);
            if (message.signature != null && $Object.hasOwnProperty.call(message, "signature") && message.signature.length)
                writer.uint32(/* id 3, wireType 2 =*/26).bytes(message.signature);
            if (message.ipfsHash != null && $Object.hasOwnProperty.call(message, "ipfsHash") && message.ipfsHash !== "")
                writer.uint32(/* id 4, wireType 2 =*/34).string(message.ipfsHash);
            if (message.version != null && $Object.hasOwnProperty.call(message, "version") && message.version !== 0)
                writer.uint32(/* id 5, wireType 0 =*/40).int32(message.version);
            if (message.ipfsHashSignature != null && $Object.hasOwnProperty.call(message, "ipfsHashSignature") && message.ipfsHashSignature.length)
                writer.uint32(/* id 6, wireType 2 =*/50).bytes(message.ipfsHashSignature);
            if (message.sceneNum != null && $Object.hasOwnProperty.call(message, "sceneNum") && message.sceneNum !== 0)
                writer.uint32(/* id 20, wireType 0 =*/160).int32(message.sceneNum);
            if (message.name != null && $Object.hasOwnProperty.call(message, "name") && message.name !== "")
                writer.uint32(/* id 21, wireType 2 =*/170).string(message.name);
            if (message.systemTagIds != null && message.systemTagIds.length)
                writer.uint32(/* id 23, wireType 2 =*/186).int32s(message.systemTagIds);
            if (message.customTagKeys != null && message.customTagKeys.length)
                for (let i = 0; i < message.customTagKeys.length; ++i)
                    writer.uint32(/* id 24, wireType 2 =*/194).string(message.customTagKeys[i]);
            if (message.baseRating != null && $Object.hasOwnProperty.call(message, "baseRating") && message.baseRating !== 0)
                writer.uint32(/* id 25, wireType 0 =*/200).int32(message.baseRating);
            if (message.size != null && $Object.hasOwnProperty.call(message, "size") && (typeof message.size === "object" ? message.size.low || message.size.high : message.size !== 0))
                writer.uint32(/* id 26, wireType 0 =*/208).int64(message.size);
            if (message.firstPublishedTimestamp != null && $Object.hasOwnProperty.call(message, "firstPublishedTimestamp") && !$Object.is(message.firstPublishedTimestamp, 0))
                writer.uint32(/* id 40, wireType 1 =*/321).double(message.firstPublishedTimestamp);
            if (message.publishedTimestamp != null && $Object.hasOwnProperty.call(message, "publishedTimestamp") && !$Object.is(message.publishedTimestamp, 0))
                writer.uint32(/* id 41, wireType 1 =*/329).double(message.publishedTimestamp);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified AlbumMeta message, length delimited. Does not implicitly {@link album.AlbumMeta.verify|verify} messages.
         * @function encodeDelimited
         * @memberof album.AlbumMeta
         * @static
         * @param {album.AlbumMeta.$Properties} message AlbumMeta message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        AlbumMeta.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes an AlbumMeta message from the specified reader or buffer.
         * @function decode
         * @memberof album.AlbumMeta
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {album.AlbumMeta & album.AlbumMeta.$Shape} AlbumMeta
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        AlbumMeta.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.album.AlbumMeta();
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
                        if ((value = reader.bytes()).length)
                            message.publicKey = value;
                        else
                            delete message.publicKey;
                        continue;
                    }
                case 2: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.identity = value;
                        else
                            delete message.identity;
                        continue;
                    }
                case 3: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.bytes()).length)
                            message.signature = value;
                        else
                            delete message.signature;
                        continue;
                    }
                case 4: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.ipfsHash = value;
                        else
                            delete message.ipfsHash;
                        continue;
                    }
                case 6: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.bytes()).length)
                            message.ipfsHashSignature = value;
                        else
                            delete message.ipfsHashSignature;
                        continue;
                    }
                case 5: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.version = value;
                        else
                            delete message.version;
                        continue;
                    }
                case 21: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.name = value;
                        else
                            delete message.name;
                        continue;
                    }
                case 20: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.sceneNum = value;
                        else
                            delete message.sceneNum;
                        continue;
                    }
                case 23: {
                        if (wireType === 2) {
                            if (!(message.systemTagIds && message.systemTagIds.length))
                                message.systemTagIds = [];
                            reader.int32s(message.systemTagIds);
                            continue;
                        }
                        if (wireType !== 0)
                            break;
                        if (!(message.systemTagIds && message.systemTagIds.length))
                            message.systemTagIds = [];
                        message.systemTagIds.push(reader.int32());
                        continue;
                    }
                case 24: {
                        if (wireType !== 2)
                            break;
                        if (!(message.customTagKeys && message.customTagKeys.length))
                            message.customTagKeys = [];
                        message.customTagKeys.push(reader.stringVerify());
                        continue;
                    }
                case 26: {
                        if (wireType !== 0)
                            break;
                        if (typeof (value = reader.int64()) === "object" ? value.low || value.high : value !== 0)
                            message.size = value;
                        else
                            delete message.size;
                        continue;
                    }
                case 25: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.baseRating = value;
                        else
                            delete message.baseRating;
                        continue;
                    }
                case 40: {
                        if (wireType !== 1)
                            break;
                        if (!$Object.is(value = reader.double(), 0))
                            message.firstPublishedTimestamp = value;
                        else
                            delete message.firstPublishedTimestamp;
                        continue;
                    }
                case 41: {
                        if (wireType !== 1)
                            break;
                        if (!$Object.is(value = reader.double(), 0))
                            message.publishedTimestamp = value;
                        else
                            delete message.publishedTimestamp;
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
         * Decodes an AlbumMeta message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof album.AlbumMeta
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {album.AlbumMeta & album.AlbumMeta.$Shape} AlbumMeta
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        AlbumMeta.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies an AlbumMeta message.
         * @function verify
         * @memberof album.AlbumMeta
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        AlbumMeta.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.publicKey != null && $Object.hasOwnProperty.call(message, "publicKey"))
                if (!(message.publicKey && typeof message.publicKey.length === "number" || $util.isString(message.publicKey)))
                    return "publicKey: buffer expected";
            if (message.identity != null && $Object.hasOwnProperty.call(message, "identity"))
                if (!$util.isString(message.identity))
                    return "identity: string expected";
            if (message.signature != null && $Object.hasOwnProperty.call(message, "signature"))
                if (!(message.signature && typeof message.signature.length === "number" || $util.isString(message.signature)))
                    return "signature: buffer expected";
            if (message.ipfsHash != null && $Object.hasOwnProperty.call(message, "ipfsHash"))
                if (!$util.isString(message.ipfsHash))
                    return "ipfsHash: string expected";
            if (message.ipfsHashSignature != null && $Object.hasOwnProperty.call(message, "ipfsHashSignature"))
                if (!(message.ipfsHashSignature && typeof message.ipfsHashSignature.length === "number" || $util.isString(message.ipfsHashSignature)))
                    return "ipfsHashSignature: buffer expected";
            if (message.version != null && $Object.hasOwnProperty.call(message, "version"))
                if (!$util.isInteger(message.version))
                    return "version: integer expected";
            if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                if (!$util.isString(message.name))
                    return "name: string expected";
            if (message.sceneNum != null && $Object.hasOwnProperty.call(message, "sceneNum"))
                if (!$util.isInteger(message.sceneNum))
                    return "sceneNum: integer expected";
            if (message.systemTagIds != null && $Object.hasOwnProperty.call(message, "systemTagIds")) {
                if (!$Array.isArray(message.systemTagIds))
                    return "systemTagIds: array expected";
                for (let i = 0; i < message.systemTagIds.length; ++i)
                    if (!$util.isInteger(message.systemTagIds[i]))
                        return "systemTagIds: integer[] expected";
            }
            if (message.customTagKeys != null && $Object.hasOwnProperty.call(message, "customTagKeys")) {
                if (!$Array.isArray(message.customTagKeys))
                    return "customTagKeys: array expected";
                for (let i = 0; i < message.customTagKeys.length; ++i)
                    if (!$util.isString(message.customTagKeys[i]))
                        return "customTagKeys: string[] expected";
            }
            if (message.size != null && $Object.hasOwnProperty.call(message, "size"))
                if (!$util.isInteger(message.size) && !(message.size && $util.isInteger(message.size.low) && $util.isInteger(message.size.high)))
                    return "size: integer|Long expected";
            if (message.baseRating != null && $Object.hasOwnProperty.call(message, "baseRating"))
                if (!$util.isInteger(message.baseRating))
                    return "baseRating: integer expected";
            if (message.firstPublishedTimestamp != null && $Object.hasOwnProperty.call(message, "firstPublishedTimestamp"))
                if (typeof message.firstPublishedTimestamp !== "number")
                    return "firstPublishedTimestamp: number expected";
            if (message.publishedTimestamp != null && $Object.hasOwnProperty.call(message, "publishedTimestamp"))
                if (typeof message.publishedTimestamp !== "number")
                    return "publishedTimestamp: number expected";
            return null;
        };

        /**
         * Creates an AlbumMeta message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof album.AlbumMeta
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {album.AlbumMeta} AlbumMeta
         */
        AlbumMeta.fromObject = function (object, _depth) {
            if (object instanceof $root.album.AlbumMeta)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".album.AlbumMeta: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.album.AlbumMeta();
            if (object.publicKey != null)
                if (object.publicKey.length)
                    if (typeof object.publicKey === "string")
                        $util.base64.decode(object.publicKey, message.publicKey = $util.newBuffer($util.base64.length(object.publicKey)), 0);
                    else if (object.publicKey.length >= 0)
                        message.publicKey = object.publicKey;
            if (object.identity != null)
                if (typeof object.identity !== "string" || object.identity.length)
                    message.identity = $String(object.identity);
            if (object.signature != null)
                if (object.signature.length)
                    if (typeof object.signature === "string")
                        $util.base64.decode(object.signature, message.signature = $util.newBuffer($util.base64.length(object.signature)), 0);
                    else if (object.signature.length >= 0)
                        message.signature = object.signature;
            if (object.ipfsHash != null)
                if (typeof object.ipfsHash !== "string" || object.ipfsHash.length)
                    message.ipfsHash = $String(object.ipfsHash);
            if (object.ipfsHashSignature != null)
                if (object.ipfsHashSignature.length)
                    if (typeof object.ipfsHashSignature === "string")
                        $util.base64.decode(object.ipfsHashSignature, message.ipfsHashSignature = $util.newBuffer($util.base64.length(object.ipfsHashSignature)), 0);
                    else if (object.ipfsHashSignature.length >= 0)
                        message.ipfsHashSignature = object.ipfsHashSignature;
            if (object.version != null)
                if ($Number(object.version) !== 0)
                    message.version = object.version | 0;
            if (object.name != null)
                if (typeof object.name !== "string" || object.name.length)
                    message.name = $String(object.name);
            if (object.sceneNum != null)
                if ($Number(object.sceneNum) !== 0)
                    message.sceneNum = object.sceneNum | 0;
            if (object.systemTagIds) {
                if (!$Array.isArray(object.systemTagIds))
                    throw $TypeError(".album.AlbumMeta.systemTagIds: array expected");
                message.systemTagIds = $Array(object.systemTagIds.length);
                for (let i = 0; i < object.systemTagIds.length; ++i)
                    message.systemTagIds[i] = object.systemTagIds[i] | 0;
            }
            if (object.customTagKeys) {
                if (!$Array.isArray(object.customTagKeys))
                    throw $TypeError(".album.AlbumMeta.customTagKeys: array expected");
                message.customTagKeys = $Array(object.customTagKeys.length);
                for (let i = 0; i < object.customTagKeys.length; ++i)
                    message.customTagKeys[i] = $String(object.customTagKeys[i]);
            }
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
            if (object.baseRating != null)
                if ($Number(object.baseRating) !== 0)
                    message.baseRating = object.baseRating | 0;
            if (object.firstPublishedTimestamp != null)
                if (!$Object.is($Number(object.firstPublishedTimestamp), 0))
                    message.firstPublishedTimestamp = $Number(object.firstPublishedTimestamp);
            if (object.publishedTimestamp != null)
                if (!$Object.is($Number(object.publishedTimestamp), 0))
                    message.publishedTimestamp = $Number(object.publishedTimestamp);
            return message;
        };

        /**
         * Creates a plain object from an AlbumMeta message. Also converts values to other types if specified.
         * @function toObject
         * @memberof album.AlbumMeta
         * @static
         * @param {album.AlbumMeta} message AlbumMeta
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        AlbumMeta.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.arrays || options.defaults) {
                object.systemTagIds = [];
                object.customTagKeys = [];
            }
            if (options.defaults) {
                if (options.bytes === $String)
                    object.publicKey = "";
                else {
                    object.publicKey = [];
                    if (options.bytes !== $Array)
                        object.publicKey = $util.newBuffer(object.publicKey);
                }
                object.identity = "";
                if (options.bytes === $String)
                    object.signature = "";
                else {
                    object.signature = [];
                    if (options.bytes !== $Array)
                        object.signature = $util.newBuffer(object.signature);
                }
                object.ipfsHash = "";
                object.version = 0;
                if (options.bytes === $String)
                    object.ipfsHashSignature = "";
                else {
                    object.ipfsHashSignature = [];
                    if (options.bytes !== $Array)
                        object.ipfsHashSignature = $util.newBuffer(object.ipfsHashSignature);
                }
                object.sceneNum = 0;
                object.name = "";
                object.baseRating = 0;
                if ($util.Long) {
                    let long = new $util.Long(0, 0, false);
                    object.size = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                } else
                    object.size = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
                object.firstPublishedTimestamp = 0;
                object.publishedTimestamp = 0;
            }
            if (message.publicKey != null && $Object.hasOwnProperty.call(message, "publicKey"))
                object.publicKey = options.bytes === $String ? $util.base64.encode(message.publicKey, 0, message.publicKey.length) : options.bytes === $Array ? $Array.prototype.slice.call(message.publicKey) : message.publicKey;
            if (message.identity != null && $Object.hasOwnProperty.call(message, "identity"))
                object.identity = message.identity;
            if (message.signature != null && $Object.hasOwnProperty.call(message, "signature"))
                object.signature = options.bytes === $String ? $util.base64.encode(message.signature, 0, message.signature.length) : options.bytes === $Array ? $Array.prototype.slice.call(message.signature) : message.signature;
            if (message.ipfsHash != null && $Object.hasOwnProperty.call(message, "ipfsHash"))
                object.ipfsHash = message.ipfsHash;
            if (message.version != null && $Object.hasOwnProperty.call(message, "version"))
                object.version = message.version;
            if (message.ipfsHashSignature != null && $Object.hasOwnProperty.call(message, "ipfsHashSignature"))
                object.ipfsHashSignature = options.bytes === $String ? $util.base64.encode(message.ipfsHashSignature, 0, message.ipfsHashSignature.length) : options.bytes === $Array ? $Array.prototype.slice.call(message.ipfsHashSignature) : message.ipfsHashSignature;
            if (message.sceneNum != null && $Object.hasOwnProperty.call(message, "sceneNum"))
                object.sceneNum = message.sceneNum;
            if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                object.name = message.name;
            if (message.systemTagIds && message.systemTagIds.length) {
                object.systemTagIds = $Array(message.systemTagIds.length);
                for (let j = 0; j < message.systemTagIds.length; ++j)
                    object.systemTagIds[j] = message.systemTagIds[j];
            }
            if (message.customTagKeys && message.customTagKeys.length) {
                object.customTagKeys = $Array(message.customTagKeys.length);
                for (let j = 0; j < message.customTagKeys.length; ++j)
                    object.customTagKeys[j] = message.customTagKeys[j];
            }
            if (message.baseRating != null && $Object.hasOwnProperty.call(message, "baseRating"))
                object.baseRating = message.baseRating;
            if (message.size != null && $Object.hasOwnProperty.call(message, "size"))
                if (typeof $BigInt !== "undefined" && options.longs === $BigInt)
                    object.size = typeof message.size === "number" ? $BigInt(message.size) : $util.Long.fromBits(message.size.low >>> 0, message.size.high >>> 0, false).toBigInt();
                else if (typeof message.size === "number")
                    object.size = options.longs === $String ? $String(message.size) : message.size;
                else
                    object.size = options.longs === $String ? $util.Long.prototype.toString.call(message.size) : options.longs === $Number ? new $util.LongBits(message.size.low >>> 0, message.size.high >>> 0).toNumber() : message.size;
            if (message.firstPublishedTimestamp != null && $Object.hasOwnProperty.call(message, "firstPublishedTimestamp"))
                object.firstPublishedTimestamp = options.json && !$isFinite(message.firstPublishedTimestamp) ? $String(message.firstPublishedTimestamp) : message.firstPublishedTimestamp;
            if (message.publishedTimestamp != null && $Object.hasOwnProperty.call(message, "publishedTimestamp"))
                object.publishedTimestamp = options.json && !$isFinite(message.publishedTimestamp) ? $String(message.publishedTimestamp) : message.publishedTimestamp;
            return object;
        };

        /**
         * Converts this AlbumMeta to JSON.
         * @function toJSON
         * @memberof album.AlbumMeta
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        AlbumMeta.prototype.toJSON = function() {
            return AlbumMeta.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for AlbumMeta
         * @function getTypeUrl
         * @memberof album.AlbumMeta
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        AlbumMeta.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/album.AlbumMeta";
        };

        return AlbumMeta;
    })();

    album.AlbumExtendList = (function() {

        /**
         * Properties of an AlbumExtendList.
         * @typedef {Object} album.AlbumExtendList.$Properties
         * @property {Array.<album.AlbumExtend.$Properties>|null} [albums] AlbumExtendList albums
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of an AlbumExtendList.
         * @memberof album
         * @interface IAlbumExtendList
         * @augments album.AlbumExtendList.$Properties
         * @deprecated Use album.AlbumExtendList.$Properties instead.
         */

        /**
         * Shape of an AlbumExtendList.
         * @typedef {album.AlbumExtendList.$Properties} album.AlbumExtendList.$Shape
         */

        /**
         * Constructs a new AlbumExtendList.
         * @memberof album
         * @classdesc Represents an AlbumExtendList.
         * @constructor
         * @param {album.AlbumExtendList.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const AlbumExtendList = function (properties) {
            this.albums = [];
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * AlbumExtendList albums.
         * @member {Array.<album.AlbumExtend.$Properties>} albums
         * @memberof album.AlbumExtendList
         * @instance
         */
        AlbumExtendList.prototype.albums = $util.emptyArray;

        /**
         * Creates a new AlbumExtendList instance using the specified properties.
         * @function create
         * @memberof album.AlbumExtendList
         * @static
         * @param {album.AlbumExtendList.$Properties=} [properties] Properties to set
         * @returns {album.AlbumExtendList} AlbumExtendList instance
         * @type {{
         *   (properties: album.AlbumExtendList.$Shape): album.AlbumExtendList & album.AlbumExtendList.$Shape;
         *   (properties?: album.AlbumExtendList.$Properties): album.AlbumExtendList;
         * }}
         */
        AlbumExtendList.create = function(properties) {
            return new AlbumExtendList(properties);
        };

        /**
         * Encodes the specified AlbumExtendList message. Does not implicitly {@link album.AlbumExtendList.verify|verify} messages.
         * @function encode
         * @memberof album.AlbumExtendList
         * @static
         * @param {album.AlbumExtendList.$Properties} message AlbumExtendList message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        AlbumExtendList.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.albums != null && message.albums.length)
                for (let i = 0; i < message.albums.length; ++i)
                    $root.album.AlbumExtend.encode(message.albums[i], writer.uint32(/* id 1, wireType 2 =*/10).fork(), _depth + 1).ldelim();
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified AlbumExtendList message, length delimited. Does not implicitly {@link album.AlbumExtendList.verify|verify} messages.
         * @function encodeDelimited
         * @memberof album.AlbumExtendList
         * @static
         * @param {album.AlbumExtendList.$Properties} message AlbumExtendList message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        AlbumExtendList.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes an AlbumExtendList message from the specified reader or buffer.
         * @function decode
         * @memberof album.AlbumExtendList
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {album.AlbumExtendList & album.AlbumExtendList.$Shape} AlbumExtendList
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        AlbumExtendList.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.album.AlbumExtendList();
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
                        if (!(message.albums && message.albums.length))
                            message.albums = [];
                        message.albums.push($root.album.AlbumExtend.decode(reader, reader.size(), $undefined, _depth + 1));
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
         * Decodes an AlbumExtendList message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof album.AlbumExtendList
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {album.AlbumExtendList & album.AlbumExtendList.$Shape} AlbumExtendList
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        AlbumExtendList.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies an AlbumExtendList message.
         * @function verify
         * @memberof album.AlbumExtendList
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        AlbumExtendList.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.albums != null && $Object.hasOwnProperty.call(message, "albums")) {
                if (!$Array.isArray(message.albums))
                    return "albums: array expected";
                for (let i = 0; i < message.albums.length; ++i) {
                    let error = $root.album.AlbumExtend.verify(message.albums[i], _depth + 1);
                    if (error)
                        return "albums." + error;
                }
            }
            return null;
        };

        /**
         * Creates an AlbumExtendList message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof album.AlbumExtendList
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {album.AlbumExtendList} AlbumExtendList
         */
        AlbumExtendList.fromObject = function (object, _depth) {
            if (object instanceof $root.album.AlbumExtendList)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".album.AlbumExtendList: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.album.AlbumExtendList();
            if (object.albums) {
                if (!$Array.isArray(object.albums))
                    throw $TypeError(".album.AlbumExtendList.albums: array expected");
                message.albums = $Array(object.albums.length);
                for (let i = 0; i < object.albums.length; ++i) {
                    if (!$util.isObject(object.albums[i]))
                        throw $TypeError(".album.AlbumExtendList.albums: object expected");
                    message.albums[i] = $root.album.AlbumExtend.fromObject(object.albums[i], _depth + 1);
                }
            }
            return message;
        };

        /**
         * Creates a plain object from an AlbumExtendList message. Also converts values to other types if specified.
         * @function toObject
         * @memberof album.AlbumExtendList
         * @static
         * @param {album.AlbumExtendList} message AlbumExtendList
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        AlbumExtendList.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.arrays || options.defaults)
                object.albums = [];
            if (message.albums && message.albums.length) {
                object.albums = $Array(message.albums.length);
                for (let j = 0; j < message.albums.length; ++j)
                    object.albums[j] = $root.album.AlbumExtend.toObject(message.albums[j], options, _depth + 1);
            }
            return object;
        };

        /**
         * Converts this AlbumExtendList to JSON.
         * @function toJSON
         * @memberof album.AlbumExtendList
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        AlbumExtendList.prototype.toJSON = function() {
            return AlbumExtendList.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for AlbumExtendList
         * @function getTypeUrl
         * @memberof album.AlbumExtendList
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        AlbumExtendList.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/album.AlbumExtendList";
        };

        return AlbumExtendList;
    })();

    album.AlbumExtend = (function() {

        /**
         * Properties of an AlbumExtend.
         * @typedef {Object} album.AlbumExtend.$Properties
         * @property {string|null} [identity] AlbumExtend identity
         * @property {number|null} [weight] AlbumExtend weight
         * @property {number|null} [rating] AlbumExtend rating
         * @property {number|null} [ratingNum] AlbumExtend ratingNum
         * @property {number|null} [totalRating] AlbumExtend totalRating
         * @property {number|Long|null} [sceneRatingNumSum] AlbumExtend sceneRatingNumSum
         * @property {number|Long|null} [sceneTotalRatingSum] AlbumExtend sceneTotalRatingSum
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of an AlbumExtend.
         * @memberof album
         * @interface IAlbumExtend
         * @augments album.AlbumExtend.$Properties
         * @deprecated Use album.AlbumExtend.$Properties instead.
         */

        /**
         * Shape of an AlbumExtend.
         * @typedef {album.AlbumExtend.$Properties} album.AlbumExtend.$Shape
         */

        /**
         * Constructs a new AlbumExtend.
         * @memberof album
         * @classdesc Represents an AlbumExtend.
         * @constructor
         * @param {album.AlbumExtend.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const AlbumExtend = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * AlbumExtend identity.
         * @member {string} identity
         * @memberof album.AlbumExtend
         * @instance
         */
        AlbumExtend.prototype.identity = "";

        /**
         * AlbumExtend weight.
         * @member {number} weight
         * @memberof album.AlbumExtend
         * @instance
         */
        AlbumExtend.prototype.weight = 0;

        /**
         * AlbumExtend rating.
         * @member {number} rating
         * @memberof album.AlbumExtend
         * @instance
         */
        AlbumExtend.prototype.rating = 0;

        /**
         * AlbumExtend ratingNum.
         * @member {number} ratingNum
         * @memberof album.AlbumExtend
         * @instance
         */
        AlbumExtend.prototype.ratingNum = 0;

        /**
         * AlbumExtend totalRating.
         * @member {number} totalRating
         * @memberof album.AlbumExtend
         * @instance
         */
        AlbumExtend.prototype.totalRating = 0;

        /**
         * AlbumExtend sceneRatingNumSum.
         * @member {number|Long} sceneRatingNumSum
         * @memberof album.AlbumExtend
         * @instance
         */
        AlbumExtend.prototype.sceneRatingNumSum = $util.Long ? $util.Long.fromBits(0,0,false) : 0;

        /**
         * AlbumExtend sceneTotalRatingSum.
         * @member {number|Long} sceneTotalRatingSum
         * @memberof album.AlbumExtend
         * @instance
         */
        AlbumExtend.prototype.sceneTotalRatingSum = $util.Long ? $util.Long.fromBits(0,0,false) : 0;

        /**
         * Creates a new AlbumExtend instance using the specified properties.
         * @function create
         * @memberof album.AlbumExtend
         * @static
         * @param {album.AlbumExtend.$Properties=} [properties] Properties to set
         * @returns {album.AlbumExtend} AlbumExtend instance
         * @type {{
         *   (properties: album.AlbumExtend.$Shape): album.AlbumExtend & album.AlbumExtend.$Shape;
         *   (properties?: album.AlbumExtend.$Properties): album.AlbumExtend;
         * }}
         */
        AlbumExtend.create = function(properties) {
            return new AlbumExtend(properties);
        };

        /**
         * Encodes the specified AlbumExtend message. Does not implicitly {@link album.AlbumExtend.verify|verify} messages.
         * @function encode
         * @memberof album.AlbumExtend
         * @static
         * @param {album.AlbumExtend.$Properties} message AlbumExtend message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        AlbumExtend.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.identity != null && $Object.hasOwnProperty.call(message, "identity") && message.identity !== "")
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.identity);
            if (message.weight != null && $Object.hasOwnProperty.call(message, "weight") && !$Object.is(message.weight, 0))
                writer.uint32(/* id 20, wireType 5 =*/165).float(message.weight);
            if (message.sceneRatingNumSum != null && $Object.hasOwnProperty.call(message, "sceneRatingNumSum") && (typeof message.sceneRatingNumSum === "object" ? message.sceneRatingNumSum.low || message.sceneRatingNumSum.high : message.sceneRatingNumSum !== 0))
                writer.uint32(/* id 23, wireType 0 =*/184).int64(message.sceneRatingNumSum);
            if (message.sceneTotalRatingSum != null && $Object.hasOwnProperty.call(message, "sceneTotalRatingSum") && (typeof message.sceneTotalRatingSum === "object" ? message.sceneTotalRatingSum.low || message.sceneTotalRatingSum.high : message.sceneTotalRatingSum !== 0))
                writer.uint32(/* id 24, wireType 0 =*/192).int64(message.sceneTotalRatingSum);
            if (message.rating != null && $Object.hasOwnProperty.call(message, "rating") && !$Object.is(message.rating, 0))
                writer.uint32(/* id 25, wireType 5 =*/205).float(message.rating);
            if (message.ratingNum != null && $Object.hasOwnProperty.call(message, "ratingNum") && message.ratingNum !== 0)
                writer.uint32(/* id 26, wireType 0 =*/208).int32(message.ratingNum);
            if (message.totalRating != null && $Object.hasOwnProperty.call(message, "totalRating") && message.totalRating !== 0)
                writer.uint32(/* id 27, wireType 0 =*/216).int32(message.totalRating);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified AlbumExtend message, length delimited. Does not implicitly {@link album.AlbumExtend.verify|verify} messages.
         * @function encodeDelimited
         * @memberof album.AlbumExtend
         * @static
         * @param {album.AlbumExtend.$Properties} message AlbumExtend message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        AlbumExtend.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes an AlbumExtend message from the specified reader or buffer.
         * @function decode
         * @memberof album.AlbumExtend
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {album.AlbumExtend & album.AlbumExtend.$Shape} AlbumExtend
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        AlbumExtend.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.album.AlbumExtend();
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
                case 20: {
                        if (wireType !== 5)
                            break;
                        if (!$Object.is(value = reader.float(), 0))
                            message.weight = value;
                        else
                            delete message.weight;
                        continue;
                    }
                case 25: {
                        if (wireType !== 5)
                            break;
                        if (!$Object.is(value = reader.float(), 0))
                            message.rating = value;
                        else
                            delete message.rating;
                        continue;
                    }
                case 26: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.ratingNum = value;
                        else
                            delete message.ratingNum;
                        continue;
                    }
                case 27: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.totalRating = value;
                        else
                            delete message.totalRating;
                        continue;
                    }
                case 23: {
                        if (wireType !== 0)
                            break;
                        if (typeof (value = reader.int64()) === "object" ? value.low || value.high : value !== 0)
                            message.sceneRatingNumSum = value;
                        else
                            delete message.sceneRatingNumSum;
                        continue;
                    }
                case 24: {
                        if (wireType !== 0)
                            break;
                        if (typeof (value = reader.int64()) === "object" ? value.low || value.high : value !== 0)
                            message.sceneTotalRatingSum = value;
                        else
                            delete message.sceneTotalRatingSum;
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
         * Decodes an AlbumExtend message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof album.AlbumExtend
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {album.AlbumExtend & album.AlbumExtend.$Shape} AlbumExtend
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        AlbumExtend.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies an AlbumExtend message.
         * @function verify
         * @memberof album.AlbumExtend
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        AlbumExtend.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.identity != null && $Object.hasOwnProperty.call(message, "identity"))
                if (!$util.isString(message.identity))
                    return "identity: string expected";
            if (message.weight != null && $Object.hasOwnProperty.call(message, "weight"))
                if (typeof message.weight !== "number")
                    return "weight: number expected";
            if (message.rating != null && $Object.hasOwnProperty.call(message, "rating"))
                if (typeof message.rating !== "number")
                    return "rating: number expected";
            if (message.ratingNum != null && $Object.hasOwnProperty.call(message, "ratingNum"))
                if (!$util.isInteger(message.ratingNum))
                    return "ratingNum: integer expected";
            if (message.totalRating != null && $Object.hasOwnProperty.call(message, "totalRating"))
                if (!$util.isInteger(message.totalRating))
                    return "totalRating: integer expected";
            if (message.sceneRatingNumSum != null && $Object.hasOwnProperty.call(message, "sceneRatingNumSum"))
                if (!$util.isInteger(message.sceneRatingNumSum) && !(message.sceneRatingNumSum && $util.isInteger(message.sceneRatingNumSum.low) && $util.isInteger(message.sceneRatingNumSum.high)))
                    return "sceneRatingNumSum: integer|Long expected";
            if (message.sceneTotalRatingSum != null && $Object.hasOwnProperty.call(message, "sceneTotalRatingSum"))
                if (!$util.isInteger(message.sceneTotalRatingSum) && !(message.sceneTotalRatingSum && $util.isInteger(message.sceneTotalRatingSum.low) && $util.isInteger(message.sceneTotalRatingSum.high)))
                    return "sceneTotalRatingSum: integer|Long expected";
            return null;
        };

        /**
         * Creates an AlbumExtend message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof album.AlbumExtend
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {album.AlbumExtend} AlbumExtend
         */
        AlbumExtend.fromObject = function (object, _depth) {
            if (object instanceof $root.album.AlbumExtend)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".album.AlbumExtend: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.album.AlbumExtend();
            if (object.identity != null)
                if (typeof object.identity !== "string" || object.identity.length)
                    message.identity = $String(object.identity);
            if (object.weight != null)
                if (!$Object.is($Number(object.weight), 0))
                    message.weight = $Number(object.weight);
            if (object.rating != null)
                if (!$Object.is($Number(object.rating), 0))
                    message.rating = $Number(object.rating);
            if (object.ratingNum != null)
                if ($Number(object.ratingNum) !== 0)
                    message.ratingNum = object.ratingNum | 0;
            if (object.totalRating != null)
                if ($Number(object.totalRating) !== 0)
                    message.totalRating = object.totalRating | 0;
            if (object.sceneRatingNumSum != null)
                if (typeof object.sceneRatingNumSum === "object" ? object.sceneRatingNumSum.low || object.sceneRatingNumSum.high : $Number(object.sceneRatingNumSum) !== 0)
                    if ($util.Long)
                        message.sceneRatingNumSum = $util.Long.fromValue(object.sceneRatingNumSum, false);
                    else if (typeof object.sceneRatingNumSum === "string")
                        message.sceneRatingNumSum = $parseInt(object.sceneRatingNumSum, 10);
                    else if (typeof object.sceneRatingNumSum === "number")
                        message.sceneRatingNumSum = object.sceneRatingNumSum;
                    else if (typeof object.sceneRatingNumSum === "object")
                        message.sceneRatingNumSum = new $util.LongBits(object.sceneRatingNumSum.low >>> 0, object.sceneRatingNumSum.high >>> 0).toNumber();
            if (object.sceneTotalRatingSum != null)
                if (typeof object.sceneTotalRatingSum === "object" ? object.sceneTotalRatingSum.low || object.sceneTotalRatingSum.high : $Number(object.sceneTotalRatingSum) !== 0)
                    if ($util.Long)
                        message.sceneTotalRatingSum = $util.Long.fromValue(object.sceneTotalRatingSum, false);
                    else if (typeof object.sceneTotalRatingSum === "string")
                        message.sceneTotalRatingSum = $parseInt(object.sceneTotalRatingSum, 10);
                    else if (typeof object.sceneTotalRatingSum === "number")
                        message.sceneTotalRatingSum = object.sceneTotalRatingSum;
                    else if (typeof object.sceneTotalRatingSum === "object")
                        message.sceneTotalRatingSum = new $util.LongBits(object.sceneTotalRatingSum.low >>> 0, object.sceneTotalRatingSum.high >>> 0).toNumber();
            return message;
        };

        /**
         * Creates a plain object from an AlbumExtend message. Also converts values to other types if specified.
         * @function toObject
         * @memberof album.AlbumExtend
         * @static
         * @param {album.AlbumExtend} message AlbumExtend
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        AlbumExtend.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.identity = "";
                object.weight = 0;
                if ($util.Long) {
                    let long = new $util.Long(0, 0, false);
                    object.sceneRatingNumSum = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                } else
                    object.sceneRatingNumSum = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
                if ($util.Long) {
                    let long = new $util.Long(0, 0, false);
                    object.sceneTotalRatingSum = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                } else
                    object.sceneTotalRatingSum = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
                object.rating = 0;
                object.ratingNum = 0;
                object.totalRating = 0;
            }
            if (message.identity != null && $Object.hasOwnProperty.call(message, "identity"))
                object.identity = message.identity;
            if (message.weight != null && $Object.hasOwnProperty.call(message, "weight"))
                object.weight = options.json && !$isFinite(message.weight) ? $String(message.weight) : message.weight;
            if (message.sceneRatingNumSum != null && $Object.hasOwnProperty.call(message, "sceneRatingNumSum"))
                if (typeof $BigInt !== "undefined" && options.longs === $BigInt)
                    object.sceneRatingNumSum = typeof message.sceneRatingNumSum === "number" ? $BigInt(message.sceneRatingNumSum) : $util.Long.fromBits(message.sceneRatingNumSum.low >>> 0, message.sceneRatingNumSum.high >>> 0, false).toBigInt();
                else if (typeof message.sceneRatingNumSum === "number")
                    object.sceneRatingNumSum = options.longs === $String ? $String(message.sceneRatingNumSum) : message.sceneRatingNumSum;
                else
                    object.sceneRatingNumSum = options.longs === $String ? $util.Long.prototype.toString.call(message.sceneRatingNumSum) : options.longs === $Number ? new $util.LongBits(message.sceneRatingNumSum.low >>> 0, message.sceneRatingNumSum.high >>> 0).toNumber() : message.sceneRatingNumSum;
            if (message.sceneTotalRatingSum != null && $Object.hasOwnProperty.call(message, "sceneTotalRatingSum"))
                if (typeof $BigInt !== "undefined" && options.longs === $BigInt)
                    object.sceneTotalRatingSum = typeof message.sceneTotalRatingSum === "number" ? $BigInt(message.sceneTotalRatingSum) : $util.Long.fromBits(message.sceneTotalRatingSum.low >>> 0, message.sceneTotalRatingSum.high >>> 0, false).toBigInt();
                else if (typeof message.sceneTotalRatingSum === "number")
                    object.sceneTotalRatingSum = options.longs === $String ? $String(message.sceneTotalRatingSum) : message.sceneTotalRatingSum;
                else
                    object.sceneTotalRatingSum = options.longs === $String ? $util.Long.prototype.toString.call(message.sceneTotalRatingSum) : options.longs === $Number ? new $util.LongBits(message.sceneTotalRatingSum.low >>> 0, message.sceneTotalRatingSum.high >>> 0).toNumber() : message.sceneTotalRatingSum;
            if (message.rating != null && $Object.hasOwnProperty.call(message, "rating"))
                object.rating = options.json && !$isFinite(message.rating) ? $String(message.rating) : message.rating;
            if (message.ratingNum != null && $Object.hasOwnProperty.call(message, "ratingNum"))
                object.ratingNum = message.ratingNum;
            if (message.totalRating != null && $Object.hasOwnProperty.call(message, "totalRating"))
                object.totalRating = message.totalRating;
            return object;
        };

        /**
         * Converts this AlbumExtend to JSON.
         * @function toJSON
         * @memberof album.AlbumExtend
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        AlbumExtend.prototype.toJSON = function() {
            return AlbumExtend.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for AlbumExtend
         * @function getTypeUrl
         * @memberof album.AlbumExtend
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        AlbumExtend.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/album.AlbumExtend";
        };

        return AlbumExtend;
    })();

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
         * @property {string|null} [ipfsHash] SceneMeta ipfsHash
         * @property {number|null} [version] SceneMeta version
         * @property {album.SceneType.Enum|null} [type] SceneMeta type
         * @property {string|null} [bookmark] SceneMeta bookmark
         * @property {number|null} [actionNum] SceneMeta actionNum
         * @property {number|null} [materialNum] SceneMeta materialNum
         * @property {number|null} [size] SceneMeta size
         * @property {common.Size.$Properties|null} [thumbnailSize] SceneMeta thumbnailSize
         * @property {number|Long|null} [attachmentSize] SceneMeta attachmentSize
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
         * SceneMeta ipfsHash.
         * @member {string} ipfsHash
         * @memberof album.SceneMeta
         * @instance
         */
        SceneMeta.prototype.ipfsHash = "";

        /**
         * SceneMeta version.
         * @member {number} version
         * @memberof album.SceneMeta
         * @instance
         */
        SceneMeta.prototype.version = 0;

        /**
         * SceneMeta type.
         * @member {album.SceneType.Enum} type
         * @memberof album.SceneMeta
         * @instance
         */
        SceneMeta.prototype.type = 0;

        /**
         * SceneMeta bookmark.
         * @member {string} bookmark
         * @memberof album.SceneMeta
         * @instance
         */
        SceneMeta.prototype.bookmark = "";

        /**
         * SceneMeta actionNum.
         * @member {number} actionNum
         * @memberof album.SceneMeta
         * @instance
         */
        SceneMeta.prototype.actionNum = 0;

        /**
         * SceneMeta materialNum.
         * @member {number} materialNum
         * @memberof album.SceneMeta
         * @instance
         */
        SceneMeta.prototype.materialNum = 0;

        /**
         * SceneMeta size.
         * @member {number} size
         * @memberof album.SceneMeta
         * @instance
         */
        SceneMeta.prototype.size = 0;

        /**
         * SceneMeta thumbnailSize.
         * @member {common.Size.$Properties|null|undefined} thumbnailSize
         * @memberof album.SceneMeta
         * @instance
         */
        SceneMeta.prototype.thumbnailSize = null;

        /**
         * SceneMeta attachmentSize.
         * @member {number|Long} attachmentSize
         * @memberof album.SceneMeta
         * @instance
         */
        SceneMeta.prototype.attachmentSize = $util.Long ? $util.Long.fromBits(0,0,false) : 0;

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
            if (message.ipfsHash != null && $Object.hasOwnProperty.call(message, "ipfsHash") && message.ipfsHash !== "")
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.ipfsHash);
            if (message.version != null && $Object.hasOwnProperty.call(message, "version") && message.version !== 0)
                writer.uint32(/* id 3, wireType 0 =*/24).int32(message.version);
            if (message.type != null && $Object.hasOwnProperty.call(message, "type") && message.type !== 0)
                writer.uint32(/* id 5, wireType 0 =*/40).int32(message.type);
            if (message.actionNum != null && $Object.hasOwnProperty.call(message, "actionNum") && message.actionNum !== 0)
                writer.uint32(/* id 20, wireType 0 =*/160).int32(message.actionNum);
            if (message.materialNum != null && $Object.hasOwnProperty.call(message, "materialNum") && message.materialNum !== 0)
                writer.uint32(/* id 21, wireType 0 =*/168).int32(message.materialNum);
            if (message.attachmentSize != null && $Object.hasOwnProperty.call(message, "attachmentSize") && (typeof message.attachmentSize === "object" ? message.attachmentSize.low || message.attachmentSize.high : message.attachmentSize !== 0))
                writer.uint32(/* id 23, wireType 0 =*/184).int64(message.attachmentSize);
            if (message.size != null && $Object.hasOwnProperty.call(message, "size") && message.size !== 0)
                writer.uint32(/* id 30, wireType 0 =*/240).int32(message.size);
            if (message.thumbnailSize != null && $Object.hasOwnProperty.call(message, "thumbnailSize"))
                $root.common.Size.encode(message.thumbnailSize, writer.uint32(/* id 31, wireType 2 =*/250).fork(), _depth + 1).ldelim();
            if (message.bookmark != null && $Object.hasOwnProperty.call(message, "bookmark") && message.bookmark !== "")
                writer.uint32(/* id 41, wireType 2 =*/330).string(message.bookmark);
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
                case 2: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.ipfsHash = value;
                        else
                            delete message.ipfsHash;
                        continue;
                    }
                case 3: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.version = value;
                        else
                            delete message.version;
                        continue;
                    }
                case 5: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.type = value;
                        else
                            delete message.type;
                        continue;
                    }
                case 41: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.bookmark = value;
                        else
                            delete message.bookmark;
                        continue;
                    }
                case 20: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.actionNum = value;
                        else
                            delete message.actionNum;
                        continue;
                    }
                case 21: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.materialNum = value;
                        else
                            delete message.materialNum;
                        continue;
                    }
                case 30: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.size = value;
                        else
                            delete message.size;
                        continue;
                    }
                case 31: {
                        if (wireType !== 2)
                            break;
                        message.thumbnailSize = $root.common.Size.decode(reader, reader.size(), $undefined, _depth + 1, message.thumbnailSize);
                        continue;
                    }
                case 23: {
                        if (wireType !== 0)
                            break;
                        if (typeof (value = reader.int64()) === "object" ? value.low || value.high : value !== 0)
                            message.attachmentSize = value;
                        else
                            delete message.attachmentSize;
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
            if (message.ipfsHash != null && $Object.hasOwnProperty.call(message, "ipfsHash"))
                if (!$util.isString(message.ipfsHash))
                    return "ipfsHash: string expected";
            if (message.version != null && $Object.hasOwnProperty.call(message, "version"))
                if (!$util.isInteger(message.version))
                    return "version: integer expected";
            if (message.type != null && $Object.hasOwnProperty.call(message, "type"))
                if (typeof message.type !== "number" || (message.type | 0) !== message.type)
                    return "type: enum value expected";
            if (message.bookmark != null && $Object.hasOwnProperty.call(message, "bookmark"))
                if (!$util.isString(message.bookmark))
                    return "bookmark: string expected";
            if (message.actionNum != null && $Object.hasOwnProperty.call(message, "actionNum"))
                if (!$util.isInteger(message.actionNum))
                    return "actionNum: integer expected";
            if (message.materialNum != null && $Object.hasOwnProperty.call(message, "materialNum"))
                if (!$util.isInteger(message.materialNum))
                    return "materialNum: integer expected";
            if (message.size != null && $Object.hasOwnProperty.call(message, "size"))
                if (!$util.isInteger(message.size))
                    return "size: integer expected";
            if (message.thumbnailSize != null && $Object.hasOwnProperty.call(message, "thumbnailSize")) {
                let error = $root.common.Size.verify(message.thumbnailSize, _depth + 1);
                if (error)
                    return "thumbnailSize." + error;
            }
            if (message.attachmentSize != null && $Object.hasOwnProperty.call(message, "attachmentSize"))
                if (!$util.isInteger(message.attachmentSize) && !(message.attachmentSize && $util.isInteger(message.attachmentSize.low) && $util.isInteger(message.attachmentSize.high)))
                    return "attachmentSize: integer|Long expected";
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
            if (object.ipfsHash != null)
                if (typeof object.ipfsHash !== "string" || object.ipfsHash.length)
                    message.ipfsHash = $String(object.ipfsHash);
            if (object.version != null)
                if ($Number(object.version) !== 0)
                    message.version = object.version | 0;
            if (object.type !== 0 && (typeof object.type !== "string" || $root.album.SceneType.Enum[object.type] !== 0))
                switch (object.type) {
                case "NORMAL":
                case 0:
                    message.type = 0;
                    break;
                case "ATTACHMENT":
                case 1:
                    message.type = 1;
                    break;
                case "VIDEO":
                case 2:
                    message.type = 2;
                    break;
                case "TEXT":
                case 3:
                    message.type = 3;
                    break;
                default:
                    if (typeof object.type === "number" && (object.type | 0) === object.type)
                        message.type = object.type;
                }
            if (object.bookmark != null)
                if (typeof object.bookmark !== "string" || object.bookmark.length)
                    message.bookmark = $String(object.bookmark);
            if (object.actionNum != null)
                if ($Number(object.actionNum) !== 0)
                    message.actionNum = object.actionNum | 0;
            if (object.materialNum != null)
                if ($Number(object.materialNum) !== 0)
                    message.materialNum = object.materialNum | 0;
            if (object.size != null)
                if ($Number(object.size) !== 0)
                    message.size = object.size | 0;
            if (object.thumbnailSize != null) {
                if (!$util.isObject(object.thumbnailSize))
                    throw $TypeError(".album.SceneMeta.thumbnailSize: object expected");
                message.thumbnailSize = $root.common.Size.fromObject(object.thumbnailSize, _depth + 1);
            }
            if (object.attachmentSize != null)
                if (typeof object.attachmentSize === "object" ? object.attachmentSize.low || object.attachmentSize.high : $Number(object.attachmentSize) !== 0)
                    if ($util.Long)
                        message.attachmentSize = $util.Long.fromValue(object.attachmentSize, false);
                    else if (typeof object.attachmentSize === "string")
                        message.attachmentSize = $parseInt(object.attachmentSize, 10);
                    else if (typeof object.attachmentSize === "number")
                        message.attachmentSize = object.attachmentSize;
                    else if (typeof object.attachmentSize === "object")
                        message.attachmentSize = new $util.LongBits(object.attachmentSize.low >>> 0, object.attachmentSize.high >>> 0).toNumber();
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
                object.ipfsHash = "";
                object.version = 0;
                object.type = options.enums === $String ? "NORMAL" : 0;
                object.actionNum = 0;
                object.materialNum = 0;
                if ($util.Long) {
                    let long = new $util.Long(0, 0, false);
                    object.attachmentSize = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                } else
                    object.attachmentSize = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
                object.size = 0;
                object.thumbnailSize = null;
                object.bookmark = "";
            }
            if (message.identity != null && $Object.hasOwnProperty.call(message, "identity"))
                object.identity = message.identity;
            if (message.ipfsHash != null && $Object.hasOwnProperty.call(message, "ipfsHash"))
                object.ipfsHash = message.ipfsHash;
            if (message.version != null && $Object.hasOwnProperty.call(message, "version"))
                object.version = message.version;
            if (message.type != null && $Object.hasOwnProperty.call(message, "type"))
                object.type = options.enums === $String ? $root.album.SceneType.Enum[message.type] === $undefined ? message.type : $root.album.SceneType.Enum[message.type] : message.type;
            if (message.actionNum != null && $Object.hasOwnProperty.call(message, "actionNum"))
                object.actionNum = message.actionNum;
            if (message.materialNum != null && $Object.hasOwnProperty.call(message, "materialNum"))
                object.materialNum = message.materialNum;
            if (message.attachmentSize != null && $Object.hasOwnProperty.call(message, "attachmentSize"))
                if (typeof $BigInt !== "undefined" && options.longs === $BigInt)
                    object.attachmentSize = typeof message.attachmentSize === "number" ? $BigInt(message.attachmentSize) : $util.Long.fromBits(message.attachmentSize.low >>> 0, message.attachmentSize.high >>> 0, false).toBigInt();
                else if (typeof message.attachmentSize === "number")
                    object.attachmentSize = options.longs === $String ? $String(message.attachmentSize) : message.attachmentSize;
                else
                    object.attachmentSize = options.longs === $String ? $util.Long.prototype.toString.call(message.attachmentSize) : options.longs === $Number ? new $util.LongBits(message.attachmentSize.low >>> 0, message.attachmentSize.high >>> 0).toNumber() : message.attachmentSize;
            if (message.size != null && $Object.hasOwnProperty.call(message, "size"))
                object.size = message.size;
            if (message.thumbnailSize != null && $Object.hasOwnProperty.call(message, "thumbnailSize"))
                object.thumbnailSize = $root.common.Size.toObject(message.thumbnailSize, options, _depth + 1);
            if (message.bookmark != null && $Object.hasOwnProperty.call(message, "bookmark"))
                object.bookmark = message.bookmark;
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

    album.SceneType = (function() {

        /**
         * Properties of a SceneType.
         * @typedef {Object} album.SceneType.$Properties
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a SceneType.
         * @memberof album
         * @interface ISceneType
         * @augments album.SceneType.$Properties
         * @deprecated Use album.SceneType.$Properties instead.
         */

        /**
         * Shape of a SceneType.
         * @typedef {album.SceneType.$Properties} album.SceneType.$Shape
         */

        /**
         * Constructs a new SceneType.
         * @memberof album
         * @classdesc Represents a SceneType.
         * @constructor
         * @param {album.SceneType.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const SceneType = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * Creates a new SceneType instance using the specified properties.
         * @function create
         * @memberof album.SceneType
         * @static
         * @param {album.SceneType.$Properties=} [properties] Properties to set
         * @returns {album.SceneType} SceneType instance
         * @type {{
         *   (properties: album.SceneType.$Shape): album.SceneType & album.SceneType.$Shape;
         *   (properties?: album.SceneType.$Properties): album.SceneType;
         * }}
         */
        SceneType.create = function(properties) {
            return new SceneType(properties);
        };

        /**
         * Encodes the specified SceneType message. Does not implicitly {@link album.SceneType.verify|verify} messages.
         * @function encode
         * @memberof album.SceneType
         * @static
         * @param {album.SceneType.$Properties} message SceneType message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SceneType.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified SceneType message, length delimited. Does not implicitly {@link album.SceneType.verify|verify} messages.
         * @function encodeDelimited
         * @memberof album.SceneType
         * @static
         * @param {album.SceneType.$Properties} message SceneType message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SceneType.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a SceneType message from the specified reader or buffer.
         * @function decode
         * @memberof album.SceneType
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {album.SceneType & album.SceneType.$Shape} SceneType
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SceneType.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.album.SceneType();
            while (reader.pos < end) {
                let start = reader.pos;
                let tag = reader.tag();
                if (tag === _end) {
                    _end = $undefined;
                    break;
                }
                reader.skipType(tag & 7, _depth, tag);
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
         * Decodes a SceneType message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof album.SceneType
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {album.SceneType & album.SceneType.$Shape} SceneType
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SceneType.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a SceneType message.
         * @function verify
         * @memberof album.SceneType
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        SceneType.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            return null;
        };

        /**
         * Creates a SceneType message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof album.SceneType
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {album.SceneType} SceneType
         */
        SceneType.fromObject = function (object, _depth) {
            if (object instanceof $root.album.SceneType)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".album.SceneType: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            return new $root.album.SceneType();
        };

        /**
         * Creates a plain object from a SceneType message. Also converts values to other types if specified.
         * @function toObject
         * @memberof album.SceneType
         * @static
         * @param {album.SceneType} message SceneType
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        SceneType.toObject = function () {
            return {};
        };

        /**
         * Converts this SceneType to JSON.
         * @function toJSON
         * @memberof album.SceneType
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        SceneType.prototype.toJSON = function() {
            return SceneType.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for SceneType
         * @function getTypeUrl
         * @memberof album.SceneType
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        SceneType.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/album.SceneType";
        };

        /**
         * Enum enum.
         * @name album.SceneType.Enum
         * @enum {number}
         * @property {number} NORMAL=0 NORMAL value
         * @property {number} ATTACHMENT=1 ATTACHMENT value
         * @property {number} VIDEO=2 VIDEO value
         * @property {number} TEXT=3 TEXT value
         */
        SceneType.Enum = (function() {
            const valuesById = $Object.create(null), values = $Object.create(valuesById);
            values[valuesById[0] = "NORMAL"] = 0;
            values[valuesById[1] = "ATTACHMENT"] = 1;
            values[valuesById[2] = "VIDEO"] = 2;
            values[valuesById[3] = "TEXT"] = 3;
            return values;
        })();

        return SceneType;
    })();

    return album;
})();

export const common = $root.common = (() => {

    /**
     * Namespace common.
     * @exports common
     * @namespace
     */
    const common = {};

    common.Size = (function() {

        /**
         * Properties of a Size.
         * @typedef {Object} common.Size.$Properties
         * @property {number|null} [width] Size width
         * @property {number|null} [height] Size height
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a Size.
         * @memberof common
         * @interface ISize
         * @augments common.Size.$Properties
         * @deprecated Use common.Size.$Properties instead.
         */

        /**
         * Shape of a Size.
         * @typedef {common.Size.$Properties} common.Size.$Shape
         */

        /**
         * Constructs a new Size.
         * @memberof common
         * @classdesc Represents a Size.
         * @constructor
         * @param {common.Size.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const Size = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * Size width.
         * @member {number} width
         * @memberof common.Size
         * @instance
         */
        Size.prototype.width = 0;

        /**
         * Size height.
         * @member {number} height
         * @memberof common.Size
         * @instance
         */
        Size.prototype.height = 0;

        /**
         * Creates a new Size instance using the specified properties.
         * @function create
         * @memberof common.Size
         * @static
         * @param {common.Size.$Properties=} [properties] Properties to set
         * @returns {common.Size} Size instance
         * @type {{
         *   (properties: common.Size.$Shape): common.Size & common.Size.$Shape;
         *   (properties?: common.Size.$Properties): common.Size;
         * }}
         */
        Size.create = function(properties) {
            return new Size(properties);
        };

        /**
         * Encodes the specified Size message. Does not implicitly {@link common.Size.verify|verify} messages.
         * @function encode
         * @memberof common.Size
         * @static
         * @param {common.Size.$Properties} message Size message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Size.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.width != null && $Object.hasOwnProperty.call(message, "width") && message.width !== 0)
                writer.uint32(/* id 1, wireType 0 =*/8).int32(message.width);
            if (message.height != null && $Object.hasOwnProperty.call(message, "height") && message.height !== 0)
                writer.uint32(/* id 2, wireType 0 =*/16).int32(message.height);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified Size message, length delimited. Does not implicitly {@link common.Size.verify|verify} messages.
         * @function encodeDelimited
         * @memberof common.Size
         * @static
         * @param {common.Size.$Properties} message Size message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Size.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a Size message from the specified reader or buffer.
         * @function decode
         * @memberof common.Size
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {common.Size & common.Size.$Shape} Size
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Size.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.common.Size();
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
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.width = value;
                        else
                            delete message.width;
                        continue;
                    }
                case 2: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.height = value;
                        else
                            delete message.height;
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
         * Decodes a Size message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof common.Size
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {common.Size & common.Size.$Shape} Size
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Size.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a Size message.
         * @function verify
         * @memberof common.Size
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Size.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.width != null && $Object.hasOwnProperty.call(message, "width"))
                if (!$util.isInteger(message.width))
                    return "width: integer expected";
            if (message.height != null && $Object.hasOwnProperty.call(message, "height"))
                if (!$util.isInteger(message.height))
                    return "height: integer expected";
            return null;
        };

        /**
         * Creates a Size message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof common.Size
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {common.Size} Size
         */
        Size.fromObject = function (object, _depth) {
            if (object instanceof $root.common.Size)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".common.Size: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.common.Size();
            if (object.width != null)
                if ($Number(object.width) !== 0)
                    message.width = object.width | 0;
            if (object.height != null)
                if ($Number(object.height) !== 0)
                    message.height = object.height | 0;
            return message;
        };

        /**
         * Creates a plain object from a Size message. Also converts values to other types if specified.
         * @function toObject
         * @memberof common.Size
         * @static
         * @param {common.Size} message Size
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Size.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.width = 0;
                object.height = 0;
            }
            if (message.width != null && $Object.hasOwnProperty.call(message, "width"))
                object.width = message.width;
            if (message.height != null && $Object.hasOwnProperty.call(message, "height"))
                object.height = message.height;
            return object;
        };

        /**
         * Converts this Size to JSON.
         * @function toJSON
         * @memberof common.Size
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Size.prototype.toJSON = function() {
            return Size.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for Size
         * @function getTypeUrl
         * @memberof common.Size
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        Size.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/common.Size";
        };

        return Size;
    })();

    return common;
})();

export {
  $root as default
};
