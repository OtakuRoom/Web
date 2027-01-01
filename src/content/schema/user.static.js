/*eslint-disable block-scoped-var, id-length, no-control-regex, no-magic-numbers, no-mixed-operators, no-prototype-builtins, no-redeclare, no-shadow, no-var, sort-vars, default-case, jsdoc/require-param*/
import $protobuf from "protobufjs/minimal.js";

// Common aliases
const $Reader = $protobuf.Reader, $Writer = $protobuf.Writer, $util = $protobuf.util;
const $Object = $util.global.Object, $undefined = $util.global.undefined, $Error = $util.global.Error, $RangeError = $util.global.RangeError, $TypeError = $util.global.TypeError, $Number = $util.global.Number, $String = $util.global.String, $isFinite = $util.global.isFinite, $Boolean = $util.global.Boolean, $Array = $util.global.Array;

// Exported root namespace
const $root = $protobuf.roots["otakuroomUser"] || ($protobuf.roots["otakuroomUser"] = {});

export const user = $root.user = (() => {

    /**
     * Namespace user.
     * @exports user
     * @namespace
     */
    const user = {};

    user.UserServerRequest = (function() {

        /**
         * Properties of a UserServerRequest.
         * @typedef {Object} user.UserServerRequest.$Properties
         * @property {number|null} [clientTimestamp] UserServerRequest clientTimestamp
         * @property {string|null} [deviceId] UserServerRequest deviceId
         * @property {string|null} [clientId] UserServerRequest clientId
         * @property {user.ConnectRequest.$Properties|null} [connectRequest] UserServerRequest connectRequest
         * @property {user.DisconnectRequest.$Properties|null} [disconnectRequest] UserServerRequest disconnectRequest
         * @property {user.SignInRequest.$Properties|null} [signInRequest] UserServerRequest signInRequest
         * @property {user.SignOutRequest.$Properties|null} [signOutRequest] UserServerRequest signOutRequest
         * @property {user.PingRequest.$Properties|null} [pingRequest] UserServerRequest pingRequest
         * @property {user.UserDetailRequest.$Properties|null} [userDetailRequest] UserServerRequest userDetailRequest
         * @property {user.ExchangeRewardRequest.$Properties|null} [exchangeRewardRequest] UserServerRequest exchangeRewardRequest
         * @property {user.BuySceneRequest.$Properties|null} [buySceneRequest] UserServerRequest buySceneRequest
         * @property {user.BuyAttachmentRequest.$Properties|null} [buyAttachmentRequest] UserServerRequest buyAttachmentRequest
         * @property {user.AiChatCostRequest.$Properties|null} [aiChatCostRequest] UserServerRequest aiChatCostRequest
         * @property {"connectRequest"|"disconnectRequest"|"signInRequest"|"signOutRequest"|"pingRequest"|"userDetailRequest"|"exchangeRewardRequest"|"buySceneRequest"|"buyAttachmentRequest"|"aiChatCostRequest"} [request] UserServerRequest request
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a UserServerRequest.
         * @memberof user
         * @interface IUserServerRequest
         * @augments user.UserServerRequest.$Properties
         * @deprecated Use user.UserServerRequest.$Properties instead.
         */

        /**
         * Narrowed shape of a UserServerRequest.
         * @typedef {{
         *   clientTimestamp?: number|null;
         *   deviceId?: string|null;
         *   clientId?: string|null;
         *   connectRequest?: user.ConnectRequest.$Shape|null;
         *   disconnectRequest?: user.DisconnectRequest.$Shape|null;
         *   signInRequest?: user.SignInRequest.$Shape|null;
         *   signOutRequest?: user.SignOutRequest.$Shape|null;
         *   pingRequest?: user.PingRequest.$Shape|null;
         *   userDetailRequest?: user.UserDetailRequest.$Shape|null;
         *   exchangeRewardRequest?: user.ExchangeRewardRequest.$Shape|null;
         *   buySceneRequest?: user.BuySceneRequest.$Shape|null;
         *   buyAttachmentRequest?: user.BuyAttachmentRequest.$Shape|null;
         *   aiChatCostRequest?: user.AiChatCostRequest.$Shape|null;
         *   $unknowns?: Array.<Uint8Array>;
         * } & (
         *   ({ request?: undefined; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "connectRequest"; connectRequest: user.ConnectRequest.$Shape; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "disconnectRequest"; connectRequest?: null; disconnectRequest: user.DisconnectRequest.$Shape; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "signInRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest: user.SignInRequest.$Shape; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "signOutRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest: user.SignOutRequest.$Shape; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "pingRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest: user.PingRequest.$Shape; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "userDetailRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest: user.UserDetailRequest.$Shape; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "exchangeRewardRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest: user.ExchangeRewardRequest.$Shape; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "buySceneRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest: user.BuySceneRequest.$Shape; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "buyAttachmentRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest: user.BuyAttachmentRequest.$Shape; aiChatCostRequest?: null }|{ request?: "aiChatCostRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest: user.AiChatCostRequest.$Shape })
         * )} user.UserServerRequest.$Shape
         */

        /**
         * Constructs a new UserServerRequest.
         * @memberof user
         * @classdesc Represents a UserServerRequest.
         * @constructor
         * @param {user.UserServerRequest.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const UserServerRequest = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * UserServerRequest clientTimestamp.
         * @member {number} clientTimestamp
         * @memberof user.UserServerRequest
         * @instance
         */
        UserServerRequest.prototype.clientTimestamp = 0;

        /**
         * UserServerRequest deviceId.
         * @member {string} deviceId
         * @memberof user.UserServerRequest
         * @instance
         */
        UserServerRequest.prototype.deviceId = "";

        /**
         * UserServerRequest clientId.
         * @member {string} clientId
         * @memberof user.UserServerRequest
         * @instance
         */
        UserServerRequest.prototype.clientId = "";

        /**
         * UserServerRequest connectRequest.
         * @member {user.ConnectRequest.$Properties|null|undefined} connectRequest
         * @memberof user.UserServerRequest
         * @instance
         */
        UserServerRequest.prototype.connectRequest = null;

        /**
         * UserServerRequest disconnectRequest.
         * @member {user.DisconnectRequest.$Properties|null|undefined} disconnectRequest
         * @memberof user.UserServerRequest
         * @instance
         */
        UserServerRequest.prototype.disconnectRequest = null;

        /**
         * UserServerRequest signInRequest.
         * @member {user.SignInRequest.$Properties|null|undefined} signInRequest
         * @memberof user.UserServerRequest
         * @instance
         */
        UserServerRequest.prototype.signInRequest = null;

        /**
         * UserServerRequest signOutRequest.
         * @member {user.SignOutRequest.$Properties|null|undefined} signOutRequest
         * @memberof user.UserServerRequest
         * @instance
         */
        UserServerRequest.prototype.signOutRequest = null;

        /**
         * UserServerRequest pingRequest.
         * @member {user.PingRequest.$Properties|null|undefined} pingRequest
         * @memberof user.UserServerRequest
         * @instance
         */
        UserServerRequest.prototype.pingRequest = null;

        /**
         * UserServerRequest userDetailRequest.
         * @member {user.UserDetailRequest.$Properties|null|undefined} userDetailRequest
         * @memberof user.UserServerRequest
         * @instance
         */
        UserServerRequest.prototype.userDetailRequest = null;

        /**
         * UserServerRequest exchangeRewardRequest.
         * @member {user.ExchangeRewardRequest.$Properties|null|undefined} exchangeRewardRequest
         * @memberof user.UserServerRequest
         * @instance
         */
        UserServerRequest.prototype.exchangeRewardRequest = null;

        /**
         * UserServerRequest buySceneRequest.
         * @member {user.BuySceneRequest.$Properties|null|undefined} buySceneRequest
         * @memberof user.UserServerRequest
         * @instance
         */
        UserServerRequest.prototype.buySceneRequest = null;

        /**
         * UserServerRequest buyAttachmentRequest.
         * @member {user.BuyAttachmentRequest.$Properties|null|undefined} buyAttachmentRequest
         * @memberof user.UserServerRequest
         * @instance
         */
        UserServerRequest.prototype.buyAttachmentRequest = null;

        /**
         * UserServerRequest aiChatCostRequest.
         * @member {user.AiChatCostRequest.$Properties|null|undefined} aiChatCostRequest
         * @memberof user.UserServerRequest
         * @instance
         */
        UserServerRequest.prototype.aiChatCostRequest = null;

        // OneOf field names bound to virtual getters and setters
        let $oneOfFields;

        /**
         * UserServerRequest request.
         * @member {"connectRequest"|"disconnectRequest"|"signInRequest"|"signOutRequest"|"pingRequest"|"userDetailRequest"|"exchangeRewardRequest"|"buySceneRequest"|"buyAttachmentRequest"|"aiChatCostRequest"|undefined} request
         * @memberof user.UserServerRequest
         * @instance
         */
        $Object.defineProperty(UserServerRequest.prototype, "request", {
            get: $util.oneOfGetter($oneOfFields = ["connectRequest", "disconnectRequest", "signInRequest", "signOutRequest", "pingRequest", "userDetailRequest", "exchangeRewardRequest", "buySceneRequest", "buyAttachmentRequest", "aiChatCostRequest"]),
            set: $util.oneOfSetter($oneOfFields)
        });

        /**
         * Creates a new UserServerRequest instance using the specified properties.
         * @function create
         * @memberof user.UserServerRequest
         * @static
         * @param {user.UserServerRequest.$Properties=} [properties] Properties to set
         * @returns {user.UserServerRequest} UserServerRequest instance
         * @type {{
         *   (properties: user.UserServerRequest.$Shape): user.UserServerRequest & user.UserServerRequest.$Shape;
         *   (properties?: user.UserServerRequest.$Properties): user.UserServerRequest;
         * }}
         */
        UserServerRequest.create = function(properties) {
            return new UserServerRequest(properties);
        };

        /**
         * Encodes the specified UserServerRequest message. Does not implicitly {@link user.UserServerRequest.verify|verify} messages.
         * @function encode
         * @memberof user.UserServerRequest
         * @static
         * @param {user.UserServerRequest.$Properties} message UserServerRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        UserServerRequest.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.clientTimestamp != null && $Object.hasOwnProperty.call(message, "clientTimestamp") && !$Object.is(message.clientTimestamp, 0))
                writer.uint32(/* id 1, wireType 1 =*/9).double(message.clientTimestamp);
            if (message.deviceId != null && $Object.hasOwnProperty.call(message, "deviceId") && message.deviceId !== "")
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.deviceId);
            if (message.clientId != null && $Object.hasOwnProperty.call(message, "clientId") && message.clientId !== "")
                writer.uint32(/* id 3, wireType 2 =*/26).string(message.clientId);
            if (message.signInRequest != null && $Object.hasOwnProperty.call(message, "signInRequest"))
                $root.user.SignInRequest.encode(message.signInRequest, writer.uint32(/* id 10, wireType 2 =*/82).fork(), _depth + 1).ldelim();
            if (message.signOutRequest != null && $Object.hasOwnProperty.call(message, "signOutRequest"))
                $root.user.SignOutRequest.encode(message.signOutRequest, writer.uint32(/* id 11, wireType 2 =*/90).fork(), _depth + 1).ldelim();
            if (message.pingRequest != null && $Object.hasOwnProperty.call(message, "pingRequest"))
                $root.user.PingRequest.encode(message.pingRequest, writer.uint32(/* id 14, wireType 2 =*/114).fork(), _depth + 1).ldelim();
            if (message.userDetailRequest != null && $Object.hasOwnProperty.call(message, "userDetailRequest"))
                $root.user.UserDetailRequest.encode(message.userDetailRequest, writer.uint32(/* id 15, wireType 2 =*/122).fork(), _depth + 1).ldelim();
            if (message.connectRequest != null && $Object.hasOwnProperty.call(message, "connectRequest"))
                $root.user.ConnectRequest.encode(message.connectRequest, writer.uint32(/* id 17, wireType 2 =*/138).fork(), _depth + 1).ldelim();
            if (message.disconnectRequest != null && $Object.hasOwnProperty.call(message, "disconnectRequest"))
                $root.user.DisconnectRequest.encode(message.disconnectRequest, writer.uint32(/* id 18, wireType 2 =*/146).fork(), _depth + 1).ldelim();
            if (message.exchangeRewardRequest != null && $Object.hasOwnProperty.call(message, "exchangeRewardRequest"))
                $root.user.ExchangeRewardRequest.encode(message.exchangeRewardRequest, writer.uint32(/* id 19, wireType 2 =*/154).fork(), _depth + 1).ldelim();
            if (message.buySceneRequest != null && $Object.hasOwnProperty.call(message, "buySceneRequest"))
                $root.user.BuySceneRequest.encode(message.buySceneRequest, writer.uint32(/* id 20, wireType 2 =*/162).fork(), _depth + 1).ldelim();
            if (message.buyAttachmentRequest != null && $Object.hasOwnProperty.call(message, "buyAttachmentRequest"))
                $root.user.BuyAttachmentRequest.encode(message.buyAttachmentRequest, writer.uint32(/* id 22, wireType 2 =*/178).fork(), _depth + 1).ldelim();
            if (message.aiChatCostRequest != null && $Object.hasOwnProperty.call(message, "aiChatCostRequest"))
                $root.user.AiChatCostRequest.encode(message.aiChatCostRequest, writer.uint32(/* id 26, wireType 2 =*/210).fork(), _depth + 1).ldelim();
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified UserServerRequest message, length delimited. Does not implicitly {@link user.UserServerRequest.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.UserServerRequest
         * @static
         * @param {user.UserServerRequest.$Properties} message UserServerRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        UserServerRequest.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a UserServerRequest message from the specified reader or buffer.
         * @function decode
         * @memberof user.UserServerRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.UserServerRequest & user.UserServerRequest.$Shape} UserServerRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        UserServerRequest.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.UserServerRequest();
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
                        if (wireType !== 1)
                            break;
                        if (!$Object.is(value = reader.double(), 0))
                            message.clientTimestamp = value;
                        else
                            delete message.clientTimestamp;
                        continue;
                    }
                case 2: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.deviceId = value;
                        else
                            delete message.deviceId;
                        continue;
                    }
                case 3: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.clientId = value;
                        else
                            delete message.clientId;
                        continue;
                    }
                case 17: {
                        if (wireType !== 2)
                            break;
                        message.connectRequest = $root.user.ConnectRequest.decode(reader, reader.size(), $undefined, _depth + 1, message.connectRequest);
                        message.request = "connectRequest";
                        continue;
                    }
                case 18: {
                        if (wireType !== 2)
                            break;
                        message.disconnectRequest = $root.user.DisconnectRequest.decode(reader, reader.size(), $undefined, _depth + 1, message.disconnectRequest);
                        message.request = "disconnectRequest";
                        continue;
                    }
                case 10: {
                        if (wireType !== 2)
                            break;
                        message.signInRequest = $root.user.SignInRequest.decode(reader, reader.size(), $undefined, _depth + 1, message.signInRequest);
                        message.request = "signInRequest";
                        continue;
                    }
                case 11: {
                        if (wireType !== 2)
                            break;
                        message.signOutRequest = $root.user.SignOutRequest.decode(reader, reader.size(), $undefined, _depth + 1, message.signOutRequest);
                        message.request = "signOutRequest";
                        continue;
                    }
                case 14: {
                        if (wireType !== 2)
                            break;
                        message.pingRequest = $root.user.PingRequest.decode(reader, reader.size(), $undefined, _depth + 1, message.pingRequest);
                        message.request = "pingRequest";
                        continue;
                    }
                case 15: {
                        if (wireType !== 2)
                            break;
                        message.userDetailRequest = $root.user.UserDetailRequest.decode(reader, reader.size(), $undefined, _depth + 1, message.userDetailRequest);
                        message.request = "userDetailRequest";
                        continue;
                    }
                case 19: {
                        if (wireType !== 2)
                            break;
                        message.exchangeRewardRequest = $root.user.ExchangeRewardRequest.decode(reader, reader.size(), $undefined, _depth + 1, message.exchangeRewardRequest);
                        message.request = "exchangeRewardRequest";
                        continue;
                    }
                case 20: {
                        if (wireType !== 2)
                            break;
                        message.buySceneRequest = $root.user.BuySceneRequest.decode(reader, reader.size(), $undefined, _depth + 1, message.buySceneRequest);
                        message.request = "buySceneRequest";
                        continue;
                    }
                case 22: {
                        if (wireType !== 2)
                            break;
                        message.buyAttachmentRequest = $root.user.BuyAttachmentRequest.decode(reader, reader.size(), $undefined, _depth + 1, message.buyAttachmentRequest);
                        message.request = "buyAttachmentRequest";
                        continue;
                    }
                case 26: {
                        if (wireType !== 2)
                            break;
                        message.aiChatCostRequest = $root.user.AiChatCostRequest.decode(reader, reader.size(), $undefined, _depth + 1, message.aiChatCostRequest);
                        message.request = "aiChatCostRequest";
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
         * Decodes a UserServerRequest message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.UserServerRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.UserServerRequest & user.UserServerRequest.$Shape} UserServerRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        UserServerRequest.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a UserServerRequest message.
         * @function verify
         * @memberof user.UserServerRequest
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        UserServerRequest.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            let properties = {};
            if (message.clientTimestamp != null && $Object.hasOwnProperty.call(message, "clientTimestamp"))
                if (typeof message.clientTimestamp !== "number")
                    return "clientTimestamp: number expected";
            if (message.deviceId != null && $Object.hasOwnProperty.call(message, "deviceId"))
                if (!$util.isString(message.deviceId))
                    return "deviceId: string expected";
            if (message.clientId != null && $Object.hasOwnProperty.call(message, "clientId"))
                if (!$util.isString(message.clientId))
                    return "clientId: string expected";
            if (message.connectRequest != null && $Object.hasOwnProperty.call(message, "connectRequest")) {
                properties.request = 1;
                {
                    let error = $root.user.ConnectRequest.verify(message.connectRequest, _depth + 1);
                    if (error)
                        return "connectRequest." + error;
                }
            }
            if (message.disconnectRequest != null && $Object.hasOwnProperty.call(message, "disconnectRequest")) {
                if (properties.request === 1)
                    return "request: multiple values";
                properties.request = 1;
                {
                    let error = $root.user.DisconnectRequest.verify(message.disconnectRequest, _depth + 1);
                    if (error)
                        return "disconnectRequest." + error;
                }
            }
            if (message.signInRequest != null && $Object.hasOwnProperty.call(message, "signInRequest")) {
                if (properties.request === 1)
                    return "request: multiple values";
                properties.request = 1;
                {
                    let error = $root.user.SignInRequest.verify(message.signInRequest, _depth + 1);
                    if (error)
                        return "signInRequest." + error;
                }
            }
            if (message.signOutRequest != null && $Object.hasOwnProperty.call(message, "signOutRequest")) {
                if (properties.request === 1)
                    return "request: multiple values";
                properties.request = 1;
                {
                    let error = $root.user.SignOutRequest.verify(message.signOutRequest, _depth + 1);
                    if (error)
                        return "signOutRequest." + error;
                }
            }
            if (message.pingRequest != null && $Object.hasOwnProperty.call(message, "pingRequest")) {
                if (properties.request === 1)
                    return "request: multiple values";
                properties.request = 1;
                {
                    let error = $root.user.PingRequest.verify(message.pingRequest, _depth + 1);
                    if (error)
                        return "pingRequest." + error;
                }
            }
            if (message.userDetailRequest != null && $Object.hasOwnProperty.call(message, "userDetailRequest")) {
                if (properties.request === 1)
                    return "request: multiple values";
                properties.request = 1;
                {
                    let error = $root.user.UserDetailRequest.verify(message.userDetailRequest, _depth + 1);
                    if (error)
                        return "userDetailRequest." + error;
                }
            }
            if (message.exchangeRewardRequest != null && $Object.hasOwnProperty.call(message, "exchangeRewardRequest")) {
                if (properties.request === 1)
                    return "request: multiple values";
                properties.request = 1;
                {
                    let error = $root.user.ExchangeRewardRequest.verify(message.exchangeRewardRequest, _depth + 1);
                    if (error)
                        return "exchangeRewardRequest." + error;
                }
            }
            if (message.buySceneRequest != null && $Object.hasOwnProperty.call(message, "buySceneRequest")) {
                if (properties.request === 1)
                    return "request: multiple values";
                properties.request = 1;
                {
                    let error = $root.user.BuySceneRequest.verify(message.buySceneRequest, _depth + 1);
                    if (error)
                        return "buySceneRequest." + error;
                }
            }
            if (message.buyAttachmentRequest != null && $Object.hasOwnProperty.call(message, "buyAttachmentRequest")) {
                if (properties.request === 1)
                    return "request: multiple values";
                properties.request = 1;
                {
                    let error = $root.user.BuyAttachmentRequest.verify(message.buyAttachmentRequest, _depth + 1);
                    if (error)
                        return "buyAttachmentRequest." + error;
                }
            }
            if (message.aiChatCostRequest != null && $Object.hasOwnProperty.call(message, "aiChatCostRequest")) {
                if (properties.request === 1)
                    return "request: multiple values";
                properties.request = 1;
                {
                    let error = $root.user.AiChatCostRequest.verify(message.aiChatCostRequest, _depth + 1);
                    if (error)
                        return "aiChatCostRequest." + error;
                }
            }
            return null;
        };

        /**
         * Creates a UserServerRequest message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.UserServerRequest
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.UserServerRequest} UserServerRequest
         */
        UserServerRequest.fromObject = function (object, _depth) {
            if (object instanceof $root.user.UserServerRequest)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.UserServerRequest: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.UserServerRequest();
            if (object.clientTimestamp != null)
                if (!$Object.is($Number(object.clientTimestamp), 0))
                    message.clientTimestamp = $Number(object.clientTimestamp);
            if (object.deviceId != null)
                if (typeof object.deviceId !== "string" || object.deviceId.length)
                    message.deviceId = $String(object.deviceId);
            if (object.clientId != null)
                if (typeof object.clientId !== "string" || object.clientId.length)
                    message.clientId = $String(object.clientId);
            if (object.connectRequest != null) {
                if (!$util.isObject(object.connectRequest))
                    throw $TypeError(".user.UserServerRequest.connectRequest: object expected");
                message.connectRequest = $root.user.ConnectRequest.fromObject(object.connectRequest, _depth + 1);
            }
            if (object.disconnectRequest != null) {
                if (!$util.isObject(object.disconnectRequest))
                    throw $TypeError(".user.UserServerRequest.disconnectRequest: object expected");
                message.disconnectRequest = $root.user.DisconnectRequest.fromObject(object.disconnectRequest, _depth + 1);
            }
            if (object.signInRequest != null) {
                if (!$util.isObject(object.signInRequest))
                    throw $TypeError(".user.UserServerRequest.signInRequest: object expected");
                message.signInRequest = $root.user.SignInRequest.fromObject(object.signInRequest, _depth + 1);
            }
            if (object.signOutRequest != null) {
                if (!$util.isObject(object.signOutRequest))
                    throw $TypeError(".user.UserServerRequest.signOutRequest: object expected");
                message.signOutRequest = $root.user.SignOutRequest.fromObject(object.signOutRequest, _depth + 1);
            }
            if (object.pingRequest != null) {
                if (!$util.isObject(object.pingRequest))
                    throw $TypeError(".user.UserServerRequest.pingRequest: object expected");
                message.pingRequest = $root.user.PingRequest.fromObject(object.pingRequest, _depth + 1);
            }
            if (object.userDetailRequest != null) {
                if (!$util.isObject(object.userDetailRequest))
                    throw $TypeError(".user.UserServerRequest.userDetailRequest: object expected");
                message.userDetailRequest = $root.user.UserDetailRequest.fromObject(object.userDetailRequest, _depth + 1);
            }
            if (object.exchangeRewardRequest != null) {
                if (!$util.isObject(object.exchangeRewardRequest))
                    throw $TypeError(".user.UserServerRequest.exchangeRewardRequest: object expected");
                message.exchangeRewardRequest = $root.user.ExchangeRewardRequest.fromObject(object.exchangeRewardRequest, _depth + 1);
            }
            if (object.buySceneRequest != null) {
                if (!$util.isObject(object.buySceneRequest))
                    throw $TypeError(".user.UserServerRequest.buySceneRequest: object expected");
                message.buySceneRequest = $root.user.BuySceneRequest.fromObject(object.buySceneRequest, _depth + 1);
            }
            if (object.buyAttachmentRequest != null) {
                if (!$util.isObject(object.buyAttachmentRequest))
                    throw $TypeError(".user.UserServerRequest.buyAttachmentRequest: object expected");
                message.buyAttachmentRequest = $root.user.BuyAttachmentRequest.fromObject(object.buyAttachmentRequest, _depth + 1);
            }
            if (object.aiChatCostRequest != null) {
                if (!$util.isObject(object.aiChatCostRequest))
                    throw $TypeError(".user.UserServerRequest.aiChatCostRequest: object expected");
                message.aiChatCostRequest = $root.user.AiChatCostRequest.fromObject(object.aiChatCostRequest, _depth + 1);
            }
            return message;
        };

        /**
         * Creates a plain object from a UserServerRequest message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.UserServerRequest
         * @static
         * @param {user.UserServerRequest} message UserServerRequest
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        UserServerRequest.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.clientTimestamp = 0;
                object.deviceId = "";
                object.clientId = "";
            }
            if (message.clientTimestamp != null && $Object.hasOwnProperty.call(message, "clientTimestamp"))
                object.clientTimestamp = options.json && !$isFinite(message.clientTimestamp) ? $String(message.clientTimestamp) : message.clientTimestamp;
            if (message.deviceId != null && $Object.hasOwnProperty.call(message, "deviceId"))
                object.deviceId = message.deviceId;
            if (message.clientId != null && $Object.hasOwnProperty.call(message, "clientId"))
                object.clientId = message.clientId;
            if (message.signInRequest != null && $Object.hasOwnProperty.call(message, "signInRequest")) {
                object.signInRequest = $root.user.SignInRequest.toObject(message.signInRequest, options, _depth + 1);
                if (options.oneofs)
                    object.request = "signInRequest";
            }
            if (message.signOutRequest != null && $Object.hasOwnProperty.call(message, "signOutRequest")) {
                object.signOutRequest = $root.user.SignOutRequest.toObject(message.signOutRequest, options, _depth + 1);
                if (options.oneofs)
                    object.request = "signOutRequest";
            }
            if (message.pingRequest != null && $Object.hasOwnProperty.call(message, "pingRequest")) {
                object.pingRequest = $root.user.PingRequest.toObject(message.pingRequest, options, _depth + 1);
                if (options.oneofs)
                    object.request = "pingRequest";
            }
            if (message.userDetailRequest != null && $Object.hasOwnProperty.call(message, "userDetailRequest")) {
                object.userDetailRequest = $root.user.UserDetailRequest.toObject(message.userDetailRequest, options, _depth + 1);
                if (options.oneofs)
                    object.request = "userDetailRequest";
            }
            if (message.connectRequest != null && $Object.hasOwnProperty.call(message, "connectRequest")) {
                object.connectRequest = $root.user.ConnectRequest.toObject(message.connectRequest, options, _depth + 1);
                if (options.oneofs)
                    object.request = "connectRequest";
            }
            if (message.disconnectRequest != null && $Object.hasOwnProperty.call(message, "disconnectRequest")) {
                object.disconnectRequest = $root.user.DisconnectRequest.toObject(message.disconnectRequest, options, _depth + 1);
                if (options.oneofs)
                    object.request = "disconnectRequest";
            }
            if (message.exchangeRewardRequest != null && $Object.hasOwnProperty.call(message, "exchangeRewardRequest")) {
                object.exchangeRewardRequest = $root.user.ExchangeRewardRequest.toObject(message.exchangeRewardRequest, options, _depth + 1);
                if (options.oneofs)
                    object.request = "exchangeRewardRequest";
            }
            if (message.buySceneRequest != null && $Object.hasOwnProperty.call(message, "buySceneRequest")) {
                object.buySceneRequest = $root.user.BuySceneRequest.toObject(message.buySceneRequest, options, _depth + 1);
                if (options.oneofs)
                    object.request = "buySceneRequest";
            }
            if (message.buyAttachmentRequest != null && $Object.hasOwnProperty.call(message, "buyAttachmentRequest")) {
                object.buyAttachmentRequest = $root.user.BuyAttachmentRequest.toObject(message.buyAttachmentRequest, options, _depth + 1);
                if (options.oneofs)
                    object.request = "buyAttachmentRequest";
            }
            if (message.aiChatCostRequest != null && $Object.hasOwnProperty.call(message, "aiChatCostRequest")) {
                object.aiChatCostRequest = $root.user.AiChatCostRequest.toObject(message.aiChatCostRequest, options, _depth + 1);
                if (options.oneofs)
                    object.request = "aiChatCostRequest";
            }
            return object;
        };

        /**
         * Converts this UserServerRequest to JSON.
         * @function toJSON
         * @memberof user.UserServerRequest
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        UserServerRequest.prototype.toJSON = function() {
            return UserServerRequest.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for UserServerRequest
         * @function getTypeUrl
         * @memberof user.UserServerRequest
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        UserServerRequest.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.UserServerRequest";
        };

        return UserServerRequest;
    })();

    user.UserServerResponse = (function() {

        /**
         * Properties of a UserServerResponse.
         * @typedef {Object} user.UserServerResponse.$Properties
         * @property {number|null} [serverTimestamp] UserServerResponse serverTimestamp
         * @property {user.ServerErrorCode.$Properties|null} [errorCode] UserServerResponse errorCode
         * @property {user.ConnectResponse.$Properties|null} [connectResponse] UserServerResponse connectResponse
         * @property {user.DisconnectResponse.$Properties|null} [disconnectResponse] UserServerResponse disconnectResponse
         * @property {user.SignInResponse.$Properties|null} [signInResponse] UserServerResponse signInResponse
         * @property {user.SignOutResponse.$Properties|null} [signOutResponse] UserServerResponse signOutResponse
         * @property {user.PingResponse.$Properties|null} [pingResponse] UserServerResponse pingResponse
         * @property {user.UserDetailResponse.$Properties|null} [userDetailResponse] UserServerResponse userDetailResponse
         * @property {user.ExchangeRewardResponse.$Properties|null} [exchangeRewardResponse] UserServerResponse exchangeRewardResponse
         * @property {user.BuyResourceResponse.$Properties|null} [buyResourceResponse] UserServerResponse buyResourceResponse
         * @property {"connectResponse"|"disconnectResponse"|"signInResponse"|"signOutResponse"|"pingResponse"|"userDetailResponse"|"exchangeRewardResponse"|"buyResourceResponse"} [response] UserServerResponse response
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a UserServerResponse.
         * @memberof user
         * @interface IUserServerResponse
         * @augments user.UserServerResponse.$Properties
         * @deprecated Use user.UserServerResponse.$Properties instead.
         */

        /**
         * Narrowed shape of a UserServerResponse.
         * @typedef {{
         *   serverTimestamp?: number|null;
         *   errorCode?: user.ServerErrorCode.$Shape|null;
         *   connectResponse?: user.ConnectResponse.$Shape|null;
         *   disconnectResponse?: user.DisconnectResponse.$Shape|null;
         *   signInResponse?: user.SignInResponse.$Shape|null;
         *   signOutResponse?: user.SignOutResponse.$Shape|null;
         *   pingResponse?: user.PingResponse.$Shape|null;
         *   userDetailResponse?: user.UserDetailResponse.$Shape|null;
         *   exchangeRewardResponse?: user.ExchangeRewardResponse.$Shape|null;
         *   buyResourceResponse?: user.BuyResourceResponse.$Shape|null;
         *   $unknowns?: Array.<Uint8Array>;
         * } & (
         *   ({ response?: undefined; connectResponse?: null; disconnectResponse?: null; signInResponse?: null; signOutResponse?: null; pingResponse?: null; userDetailResponse?: null; exchangeRewardResponse?: null; buyResourceResponse?: null }|{ response?: "connectResponse"; connectResponse: user.ConnectResponse.$Shape; disconnectResponse?: null; signInResponse?: null; signOutResponse?: null; pingResponse?: null; userDetailResponse?: null; exchangeRewardResponse?: null; buyResourceResponse?: null }|{ response?: "disconnectResponse"; connectResponse?: null; disconnectResponse: user.DisconnectResponse.$Shape; signInResponse?: null; signOutResponse?: null; pingResponse?: null; userDetailResponse?: null; exchangeRewardResponse?: null; buyResourceResponse?: null }|{ response?: "signInResponse"; connectResponse?: null; disconnectResponse?: null; signInResponse: user.SignInResponse.$Shape; signOutResponse?: null; pingResponse?: null; userDetailResponse?: null; exchangeRewardResponse?: null; buyResourceResponse?: null }|{ response?: "signOutResponse"; connectResponse?: null; disconnectResponse?: null; signInResponse?: null; signOutResponse: user.SignOutResponse.$Shape; pingResponse?: null; userDetailResponse?: null; exchangeRewardResponse?: null; buyResourceResponse?: null }|{ response?: "pingResponse"; connectResponse?: null; disconnectResponse?: null; signInResponse?: null; signOutResponse?: null; pingResponse: user.PingResponse.$Shape; userDetailResponse?: null; exchangeRewardResponse?: null; buyResourceResponse?: null }|{ response?: "userDetailResponse"; connectResponse?: null; disconnectResponse?: null; signInResponse?: null; signOutResponse?: null; pingResponse?: null; userDetailResponse: user.UserDetailResponse.$Shape; exchangeRewardResponse?: null; buyResourceResponse?: null }|{ response?: "exchangeRewardResponse"; connectResponse?: null; disconnectResponse?: null; signInResponse?: null; signOutResponse?: null; pingResponse?: null; userDetailResponse?: null; exchangeRewardResponse: user.ExchangeRewardResponse.$Shape; buyResourceResponse?: null }|{ response?: "buyResourceResponse"; connectResponse?: null; disconnectResponse?: null; signInResponse?: null; signOutResponse?: null; pingResponse?: null; userDetailResponse?: null; exchangeRewardResponse?: null; buyResourceResponse: user.BuyResourceResponse.$Shape })
         * )} user.UserServerResponse.$Shape
         */

        /**
         * Constructs a new UserServerResponse.
         * @memberof user
         * @classdesc Represents a UserServerResponse.
         * @constructor
         * @param {user.UserServerResponse.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const UserServerResponse = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * UserServerResponse serverTimestamp.
         * @member {number} serverTimestamp
         * @memberof user.UserServerResponse
         * @instance
         */
        UserServerResponse.prototype.serverTimestamp = 0;

        /**
         * UserServerResponse errorCode.
         * @member {user.ServerErrorCode.$Properties|null|undefined} errorCode
         * @memberof user.UserServerResponse
         * @instance
         */
        UserServerResponse.prototype.errorCode = null;

        /**
         * UserServerResponse connectResponse.
         * @member {user.ConnectResponse.$Properties|null|undefined} connectResponse
         * @memberof user.UserServerResponse
         * @instance
         */
        UserServerResponse.prototype.connectResponse = null;

        /**
         * UserServerResponse disconnectResponse.
         * @member {user.DisconnectResponse.$Properties|null|undefined} disconnectResponse
         * @memberof user.UserServerResponse
         * @instance
         */
        UserServerResponse.prototype.disconnectResponse = null;

        /**
         * UserServerResponse signInResponse.
         * @member {user.SignInResponse.$Properties|null|undefined} signInResponse
         * @memberof user.UserServerResponse
         * @instance
         */
        UserServerResponse.prototype.signInResponse = null;

        /**
         * UserServerResponse signOutResponse.
         * @member {user.SignOutResponse.$Properties|null|undefined} signOutResponse
         * @memberof user.UserServerResponse
         * @instance
         */
        UserServerResponse.prototype.signOutResponse = null;

        /**
         * UserServerResponse pingResponse.
         * @member {user.PingResponse.$Properties|null|undefined} pingResponse
         * @memberof user.UserServerResponse
         * @instance
         */
        UserServerResponse.prototype.pingResponse = null;

        /**
         * UserServerResponse userDetailResponse.
         * @member {user.UserDetailResponse.$Properties|null|undefined} userDetailResponse
         * @memberof user.UserServerResponse
         * @instance
         */
        UserServerResponse.prototype.userDetailResponse = null;

        /**
         * UserServerResponse exchangeRewardResponse.
         * @member {user.ExchangeRewardResponse.$Properties|null|undefined} exchangeRewardResponse
         * @memberof user.UserServerResponse
         * @instance
         */
        UserServerResponse.prototype.exchangeRewardResponse = null;

        /**
         * UserServerResponse buyResourceResponse.
         * @member {user.BuyResourceResponse.$Properties|null|undefined} buyResourceResponse
         * @memberof user.UserServerResponse
         * @instance
         */
        UserServerResponse.prototype.buyResourceResponse = null;

        // OneOf field names bound to virtual getters and setters
        let $oneOfFields;

        /**
         * UserServerResponse response.
         * @member {"connectResponse"|"disconnectResponse"|"signInResponse"|"signOutResponse"|"pingResponse"|"userDetailResponse"|"exchangeRewardResponse"|"buyResourceResponse"|undefined} response
         * @memberof user.UserServerResponse
         * @instance
         */
        $Object.defineProperty(UserServerResponse.prototype, "response", {
            get: $util.oneOfGetter($oneOfFields = ["connectResponse", "disconnectResponse", "signInResponse", "signOutResponse", "pingResponse", "userDetailResponse", "exchangeRewardResponse", "buyResourceResponse"]),
            set: $util.oneOfSetter($oneOfFields)
        });

        /**
         * Creates a new UserServerResponse instance using the specified properties.
         * @function create
         * @memberof user.UserServerResponse
         * @static
         * @param {user.UserServerResponse.$Properties=} [properties] Properties to set
         * @returns {user.UserServerResponse} UserServerResponse instance
         * @type {{
         *   (properties: user.UserServerResponse.$Shape): user.UserServerResponse & user.UserServerResponse.$Shape;
         *   (properties?: user.UserServerResponse.$Properties): user.UserServerResponse;
         * }}
         */
        UserServerResponse.create = function(properties) {
            return new UserServerResponse(properties);
        };

        /**
         * Encodes the specified UserServerResponse message. Does not implicitly {@link user.UserServerResponse.verify|verify} messages.
         * @function encode
         * @memberof user.UserServerResponse
         * @static
         * @param {user.UserServerResponse.$Properties} message UserServerResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        UserServerResponse.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.serverTimestamp != null && $Object.hasOwnProperty.call(message, "serverTimestamp") && !$Object.is(message.serverTimestamp, 0))
                writer.uint32(/* id 1, wireType 1 =*/9).double(message.serverTimestamp);
            if (message.errorCode != null && $Object.hasOwnProperty.call(message, "errorCode"))
                $root.user.ServerErrorCode.encode(message.errorCode, writer.uint32(/* id 2, wireType 2 =*/18).fork(), _depth + 1).ldelim();
            if (message.signInResponse != null && $Object.hasOwnProperty.call(message, "signInResponse"))
                $root.user.SignInResponse.encode(message.signInResponse, writer.uint32(/* id 10, wireType 2 =*/82).fork(), _depth + 1).ldelim();
            if (message.signOutResponse != null && $Object.hasOwnProperty.call(message, "signOutResponse"))
                $root.user.SignOutResponse.encode(message.signOutResponse, writer.uint32(/* id 11, wireType 2 =*/90).fork(), _depth + 1).ldelim();
            if (message.pingResponse != null && $Object.hasOwnProperty.call(message, "pingResponse"))
                $root.user.PingResponse.encode(message.pingResponse, writer.uint32(/* id 14, wireType 2 =*/114).fork(), _depth + 1).ldelim();
            if (message.userDetailResponse != null && $Object.hasOwnProperty.call(message, "userDetailResponse"))
                $root.user.UserDetailResponse.encode(message.userDetailResponse, writer.uint32(/* id 15, wireType 2 =*/122).fork(), _depth + 1).ldelim();
            if (message.connectResponse != null && $Object.hasOwnProperty.call(message, "connectResponse"))
                $root.user.ConnectResponse.encode(message.connectResponse, writer.uint32(/* id 17, wireType 2 =*/138).fork(), _depth + 1).ldelim();
            if (message.disconnectResponse != null && $Object.hasOwnProperty.call(message, "disconnectResponse"))
                $root.user.DisconnectResponse.encode(message.disconnectResponse, writer.uint32(/* id 18, wireType 2 =*/146).fork(), _depth + 1).ldelim();
            if (message.exchangeRewardResponse != null && $Object.hasOwnProperty.call(message, "exchangeRewardResponse"))
                $root.user.ExchangeRewardResponse.encode(message.exchangeRewardResponse, writer.uint32(/* id 19, wireType 2 =*/154).fork(), _depth + 1).ldelim();
            if (message.buyResourceResponse != null && $Object.hasOwnProperty.call(message, "buyResourceResponse"))
                $root.user.BuyResourceResponse.encode(message.buyResourceResponse, writer.uint32(/* id 20, wireType 2 =*/162).fork(), _depth + 1).ldelim();
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified UserServerResponse message, length delimited. Does not implicitly {@link user.UserServerResponse.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.UserServerResponse
         * @static
         * @param {user.UserServerResponse.$Properties} message UserServerResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        UserServerResponse.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a UserServerResponse message from the specified reader or buffer.
         * @function decode
         * @memberof user.UserServerResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.UserServerResponse & user.UserServerResponse.$Shape} UserServerResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        UserServerResponse.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.UserServerResponse();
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
                        if (wireType !== 1)
                            break;
                        if (!$Object.is(value = reader.double(), 0))
                            message.serverTimestamp = value;
                        else
                            delete message.serverTimestamp;
                        continue;
                    }
                case 2: {
                        if (wireType !== 2)
                            break;
                        message.errorCode = $root.user.ServerErrorCode.decode(reader, reader.size(), $undefined, _depth + 1, message.errorCode);
                        continue;
                    }
                case 17: {
                        if (wireType !== 2)
                            break;
                        message.connectResponse = $root.user.ConnectResponse.decode(reader, reader.size(), $undefined, _depth + 1, message.connectResponse);
                        message.response = "connectResponse";
                        continue;
                    }
                case 18: {
                        if (wireType !== 2)
                            break;
                        message.disconnectResponse = $root.user.DisconnectResponse.decode(reader, reader.size(), $undefined, _depth + 1, message.disconnectResponse);
                        message.response = "disconnectResponse";
                        continue;
                    }
                case 10: {
                        if (wireType !== 2)
                            break;
                        message.signInResponse = $root.user.SignInResponse.decode(reader, reader.size(), $undefined, _depth + 1, message.signInResponse);
                        message.response = "signInResponse";
                        continue;
                    }
                case 11: {
                        if (wireType !== 2)
                            break;
                        message.signOutResponse = $root.user.SignOutResponse.decode(reader, reader.size(), $undefined, _depth + 1, message.signOutResponse);
                        message.response = "signOutResponse";
                        continue;
                    }
                case 14: {
                        if (wireType !== 2)
                            break;
                        message.pingResponse = $root.user.PingResponse.decode(reader, reader.size(), $undefined, _depth + 1, message.pingResponse);
                        message.response = "pingResponse";
                        continue;
                    }
                case 15: {
                        if (wireType !== 2)
                            break;
                        message.userDetailResponse = $root.user.UserDetailResponse.decode(reader, reader.size(), $undefined, _depth + 1, message.userDetailResponse);
                        message.response = "userDetailResponse";
                        continue;
                    }
                case 19: {
                        if (wireType !== 2)
                            break;
                        message.exchangeRewardResponse = $root.user.ExchangeRewardResponse.decode(reader, reader.size(), $undefined, _depth + 1, message.exchangeRewardResponse);
                        message.response = "exchangeRewardResponse";
                        continue;
                    }
                case 20: {
                        if (wireType !== 2)
                            break;
                        message.buyResourceResponse = $root.user.BuyResourceResponse.decode(reader, reader.size(), $undefined, _depth + 1, message.buyResourceResponse);
                        message.response = "buyResourceResponse";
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
         * Decodes a UserServerResponse message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.UserServerResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.UserServerResponse & user.UserServerResponse.$Shape} UserServerResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        UserServerResponse.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a UserServerResponse message.
         * @function verify
         * @memberof user.UserServerResponse
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        UserServerResponse.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            let properties = {};
            if (message.serverTimestamp != null && $Object.hasOwnProperty.call(message, "serverTimestamp"))
                if (typeof message.serverTimestamp !== "number")
                    return "serverTimestamp: number expected";
            if (message.errorCode != null && $Object.hasOwnProperty.call(message, "errorCode")) {
                let error = $root.user.ServerErrorCode.verify(message.errorCode, _depth + 1);
                if (error)
                    return "errorCode." + error;
            }
            if (message.connectResponse != null && $Object.hasOwnProperty.call(message, "connectResponse")) {
                properties.response = 1;
                {
                    let error = $root.user.ConnectResponse.verify(message.connectResponse, _depth + 1);
                    if (error)
                        return "connectResponse." + error;
                }
            }
            if (message.disconnectResponse != null && $Object.hasOwnProperty.call(message, "disconnectResponse")) {
                if (properties.response === 1)
                    return "response: multiple values";
                properties.response = 1;
                {
                    let error = $root.user.DisconnectResponse.verify(message.disconnectResponse, _depth + 1);
                    if (error)
                        return "disconnectResponse." + error;
                }
            }
            if (message.signInResponse != null && $Object.hasOwnProperty.call(message, "signInResponse")) {
                if (properties.response === 1)
                    return "response: multiple values";
                properties.response = 1;
                {
                    let error = $root.user.SignInResponse.verify(message.signInResponse, _depth + 1);
                    if (error)
                        return "signInResponse." + error;
                }
            }
            if (message.signOutResponse != null && $Object.hasOwnProperty.call(message, "signOutResponse")) {
                if (properties.response === 1)
                    return "response: multiple values";
                properties.response = 1;
                {
                    let error = $root.user.SignOutResponse.verify(message.signOutResponse, _depth + 1);
                    if (error)
                        return "signOutResponse." + error;
                }
            }
            if (message.pingResponse != null && $Object.hasOwnProperty.call(message, "pingResponse")) {
                if (properties.response === 1)
                    return "response: multiple values";
                properties.response = 1;
                {
                    let error = $root.user.PingResponse.verify(message.pingResponse, _depth + 1);
                    if (error)
                        return "pingResponse." + error;
                }
            }
            if (message.userDetailResponse != null && $Object.hasOwnProperty.call(message, "userDetailResponse")) {
                if (properties.response === 1)
                    return "response: multiple values";
                properties.response = 1;
                {
                    let error = $root.user.UserDetailResponse.verify(message.userDetailResponse, _depth + 1);
                    if (error)
                        return "userDetailResponse." + error;
                }
            }
            if (message.exchangeRewardResponse != null && $Object.hasOwnProperty.call(message, "exchangeRewardResponse")) {
                if (properties.response === 1)
                    return "response: multiple values";
                properties.response = 1;
                {
                    let error = $root.user.ExchangeRewardResponse.verify(message.exchangeRewardResponse, _depth + 1);
                    if (error)
                        return "exchangeRewardResponse." + error;
                }
            }
            if (message.buyResourceResponse != null && $Object.hasOwnProperty.call(message, "buyResourceResponse")) {
                if (properties.response === 1)
                    return "response: multiple values";
                properties.response = 1;
                {
                    let error = $root.user.BuyResourceResponse.verify(message.buyResourceResponse, _depth + 1);
                    if (error)
                        return "buyResourceResponse." + error;
                }
            }
            return null;
        };

        /**
         * Creates a UserServerResponse message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.UserServerResponse
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.UserServerResponse} UserServerResponse
         */
        UserServerResponse.fromObject = function (object, _depth) {
            if (object instanceof $root.user.UserServerResponse)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.UserServerResponse: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.UserServerResponse();
            if (object.serverTimestamp != null)
                if (!$Object.is($Number(object.serverTimestamp), 0))
                    message.serverTimestamp = $Number(object.serverTimestamp);
            if (object.errorCode != null) {
                if (!$util.isObject(object.errorCode))
                    throw $TypeError(".user.UserServerResponse.errorCode: object expected");
                message.errorCode = $root.user.ServerErrorCode.fromObject(object.errorCode, _depth + 1);
            }
            if (object.connectResponse != null) {
                if (!$util.isObject(object.connectResponse))
                    throw $TypeError(".user.UserServerResponse.connectResponse: object expected");
                message.connectResponse = $root.user.ConnectResponse.fromObject(object.connectResponse, _depth + 1);
            }
            if (object.disconnectResponse != null) {
                if (!$util.isObject(object.disconnectResponse))
                    throw $TypeError(".user.UserServerResponse.disconnectResponse: object expected");
                message.disconnectResponse = $root.user.DisconnectResponse.fromObject(object.disconnectResponse, _depth + 1);
            }
            if (object.signInResponse != null) {
                if (!$util.isObject(object.signInResponse))
                    throw $TypeError(".user.UserServerResponse.signInResponse: object expected");
                message.signInResponse = $root.user.SignInResponse.fromObject(object.signInResponse, _depth + 1);
            }
            if (object.signOutResponse != null) {
                if (!$util.isObject(object.signOutResponse))
                    throw $TypeError(".user.UserServerResponse.signOutResponse: object expected");
                message.signOutResponse = $root.user.SignOutResponse.fromObject(object.signOutResponse, _depth + 1);
            }
            if (object.pingResponse != null) {
                if (!$util.isObject(object.pingResponse))
                    throw $TypeError(".user.UserServerResponse.pingResponse: object expected");
                message.pingResponse = $root.user.PingResponse.fromObject(object.pingResponse, _depth + 1);
            }
            if (object.userDetailResponse != null) {
                if (!$util.isObject(object.userDetailResponse))
                    throw $TypeError(".user.UserServerResponse.userDetailResponse: object expected");
                message.userDetailResponse = $root.user.UserDetailResponse.fromObject(object.userDetailResponse, _depth + 1);
            }
            if (object.exchangeRewardResponse != null) {
                if (!$util.isObject(object.exchangeRewardResponse))
                    throw $TypeError(".user.UserServerResponse.exchangeRewardResponse: object expected");
                message.exchangeRewardResponse = $root.user.ExchangeRewardResponse.fromObject(object.exchangeRewardResponse, _depth + 1);
            }
            if (object.buyResourceResponse != null) {
                if (!$util.isObject(object.buyResourceResponse))
                    throw $TypeError(".user.UserServerResponse.buyResourceResponse: object expected");
                message.buyResourceResponse = $root.user.BuyResourceResponse.fromObject(object.buyResourceResponse, _depth + 1);
            }
            return message;
        };

        /**
         * Creates a plain object from a UserServerResponse message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.UserServerResponse
         * @static
         * @param {user.UserServerResponse} message UserServerResponse
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        UserServerResponse.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.serverTimestamp = 0;
                object.errorCode = null;
            }
            if (message.serverTimestamp != null && $Object.hasOwnProperty.call(message, "serverTimestamp"))
                object.serverTimestamp = options.json && !$isFinite(message.serverTimestamp) ? $String(message.serverTimestamp) : message.serverTimestamp;
            if (message.errorCode != null && $Object.hasOwnProperty.call(message, "errorCode"))
                object.errorCode = $root.user.ServerErrorCode.toObject(message.errorCode, options, _depth + 1);
            if (message.signInResponse != null && $Object.hasOwnProperty.call(message, "signInResponse")) {
                object.signInResponse = $root.user.SignInResponse.toObject(message.signInResponse, options, _depth + 1);
                if (options.oneofs)
                    object.response = "signInResponse";
            }
            if (message.signOutResponse != null && $Object.hasOwnProperty.call(message, "signOutResponse")) {
                object.signOutResponse = $root.user.SignOutResponse.toObject(message.signOutResponse, options, _depth + 1);
                if (options.oneofs)
                    object.response = "signOutResponse";
            }
            if (message.pingResponse != null && $Object.hasOwnProperty.call(message, "pingResponse")) {
                object.pingResponse = $root.user.PingResponse.toObject(message.pingResponse, options, _depth + 1);
                if (options.oneofs)
                    object.response = "pingResponse";
            }
            if (message.userDetailResponse != null && $Object.hasOwnProperty.call(message, "userDetailResponse")) {
                object.userDetailResponse = $root.user.UserDetailResponse.toObject(message.userDetailResponse, options, _depth + 1);
                if (options.oneofs)
                    object.response = "userDetailResponse";
            }
            if (message.connectResponse != null && $Object.hasOwnProperty.call(message, "connectResponse")) {
                object.connectResponse = $root.user.ConnectResponse.toObject(message.connectResponse, options, _depth + 1);
                if (options.oneofs)
                    object.response = "connectResponse";
            }
            if (message.disconnectResponse != null && $Object.hasOwnProperty.call(message, "disconnectResponse")) {
                object.disconnectResponse = $root.user.DisconnectResponse.toObject(message.disconnectResponse, options, _depth + 1);
                if (options.oneofs)
                    object.response = "disconnectResponse";
            }
            if (message.exchangeRewardResponse != null && $Object.hasOwnProperty.call(message, "exchangeRewardResponse")) {
                object.exchangeRewardResponse = $root.user.ExchangeRewardResponse.toObject(message.exchangeRewardResponse, options, _depth + 1);
                if (options.oneofs)
                    object.response = "exchangeRewardResponse";
            }
            if (message.buyResourceResponse != null && $Object.hasOwnProperty.call(message, "buyResourceResponse")) {
                object.buyResourceResponse = $root.user.BuyResourceResponse.toObject(message.buyResourceResponse, options, _depth + 1);
                if (options.oneofs)
                    object.response = "buyResourceResponse";
            }
            return object;
        };

        /**
         * Converts this UserServerResponse to JSON.
         * @function toJSON
         * @memberof user.UserServerResponse
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        UserServerResponse.prototype.toJSON = function() {
            return UserServerResponse.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for UserServerResponse
         * @function getTypeUrl
         * @memberof user.UserServerResponse
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        UserServerResponse.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.UserServerResponse";
        };

        return UserServerResponse;
    })();

    user.ServerErrorCode = (function() {

        /**
         * Properties of a ServerErrorCode.
         * @typedef {Object} user.ServerErrorCode.$Properties
         * @property {number|null} [code] ServerErrorCode code
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a ServerErrorCode.
         * @memberof user
         * @interface IServerErrorCode
         * @augments user.ServerErrorCode.$Properties
         * @deprecated Use user.ServerErrorCode.$Properties instead.
         */

        /**
         * Shape of a ServerErrorCode.
         * @typedef {user.ServerErrorCode.$Properties} user.ServerErrorCode.$Shape
         */

        /**
         * Constructs a new ServerErrorCode.
         * @memberof user
         * @classdesc Represents a ServerErrorCode.
         * @constructor
         * @param {user.ServerErrorCode.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const ServerErrorCode = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * ServerErrorCode code.
         * @member {number} code
         * @memberof user.ServerErrorCode
         * @instance
         */
        ServerErrorCode.prototype.code = 0;

        /**
         * Creates a new ServerErrorCode instance using the specified properties.
         * @function create
         * @memberof user.ServerErrorCode
         * @static
         * @param {user.ServerErrorCode.$Properties=} [properties] Properties to set
         * @returns {user.ServerErrorCode} ServerErrorCode instance
         * @type {{
         *   (properties: user.ServerErrorCode.$Shape): user.ServerErrorCode & user.ServerErrorCode.$Shape;
         *   (properties?: user.ServerErrorCode.$Properties): user.ServerErrorCode;
         * }}
         */
        ServerErrorCode.create = function(properties) {
            return new ServerErrorCode(properties);
        };

        /**
         * Encodes the specified ServerErrorCode message. Does not implicitly {@link user.ServerErrorCode.verify|verify} messages.
         * @function encode
         * @memberof user.ServerErrorCode
         * @static
         * @param {user.ServerErrorCode.$Properties} message ServerErrorCode message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        ServerErrorCode.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.code != null && $Object.hasOwnProperty.call(message, "code") && message.code !== 0)
                writer.uint32(/* id 1, wireType 0 =*/8).uint32(message.code);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified ServerErrorCode message, length delimited. Does not implicitly {@link user.ServerErrorCode.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.ServerErrorCode
         * @static
         * @param {user.ServerErrorCode.$Properties} message ServerErrorCode message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        ServerErrorCode.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a ServerErrorCode message from the specified reader or buffer.
         * @function decode
         * @memberof user.ServerErrorCode
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.ServerErrorCode & user.ServerErrorCode.$Shape} ServerErrorCode
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        ServerErrorCode.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.ServerErrorCode();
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
                        if (value = reader.uint32())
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
         * Decodes a ServerErrorCode message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.ServerErrorCode
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.ServerErrorCode & user.ServerErrorCode.$Shape} ServerErrorCode
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        ServerErrorCode.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a ServerErrorCode message.
         * @function verify
         * @memberof user.ServerErrorCode
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        ServerErrorCode.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.code != null && $Object.hasOwnProperty.call(message, "code"))
                if (!$util.isInteger(message.code))
                    return "code: integer expected";
            return null;
        };

        /**
         * Creates a ServerErrorCode message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.ServerErrorCode
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.ServerErrorCode} ServerErrorCode
         */
        ServerErrorCode.fromObject = function (object, _depth) {
            if (object instanceof $root.user.ServerErrorCode)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.ServerErrorCode: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.ServerErrorCode();
            if (object.code != null)
                if ($Number(object.code) !== 0)
                    message.code = object.code >>> 0;
            return message;
        };

        /**
         * Creates a plain object from a ServerErrorCode message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.ServerErrorCode
         * @static
         * @param {user.ServerErrorCode} message ServerErrorCode
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        ServerErrorCode.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults)
                object.code = 0;
            if (message.code != null && $Object.hasOwnProperty.call(message, "code"))
                object.code = message.code;
            return object;
        };

        /**
         * Converts this ServerErrorCode to JSON.
         * @function toJSON
         * @memberof user.ServerErrorCode
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        ServerErrorCode.prototype.toJSON = function() {
            return ServerErrorCode.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for ServerErrorCode
         * @function getTypeUrl
         * @memberof user.ServerErrorCode
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        ServerErrorCode.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.ServerErrorCode";
        };

        return ServerErrorCode;
    })();

    user.ConnectRequest = (function() {

        /**
         * Properties of a ConnectRequest.
         * @typedef {Object} user.ConnectRequest.$Properties
         * @property {string|null} [clientVersion] ConnectRequest clientVersion
         * @property {string|null} [deviceName] ConnectRequest deviceName
         * @property {common.PackageType.Enum|null} [packageType] ConnectRequest packageType
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a ConnectRequest.
         * @memberof user
         * @interface IConnectRequest
         * @augments user.ConnectRequest.$Properties
         * @deprecated Use user.ConnectRequest.$Properties instead.
         */

        /**
         * Shape of a ConnectRequest.
         * @typedef {user.ConnectRequest.$Properties} user.ConnectRequest.$Shape
         */

        /**
         * Constructs a new ConnectRequest.
         * @memberof user
         * @classdesc Represents a ConnectRequest.
         * @constructor
         * @param {user.ConnectRequest.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const ConnectRequest = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * ConnectRequest clientVersion.
         * @member {string} clientVersion
         * @memberof user.ConnectRequest
         * @instance
         */
        ConnectRequest.prototype.clientVersion = "";

        /**
         * ConnectRequest deviceName.
         * @member {string} deviceName
         * @memberof user.ConnectRequest
         * @instance
         */
        ConnectRequest.prototype.deviceName = "";

        /**
         * ConnectRequest packageType.
         * @member {common.PackageType.Enum} packageType
         * @memberof user.ConnectRequest
         * @instance
         */
        ConnectRequest.prototype.packageType = 0;

        /**
         * Creates a new ConnectRequest instance using the specified properties.
         * @function create
         * @memberof user.ConnectRequest
         * @static
         * @param {user.ConnectRequest.$Properties=} [properties] Properties to set
         * @returns {user.ConnectRequest} ConnectRequest instance
         * @type {{
         *   (properties: user.ConnectRequest.$Shape): user.ConnectRequest & user.ConnectRequest.$Shape;
         *   (properties?: user.ConnectRequest.$Properties): user.ConnectRequest;
         * }}
         */
        ConnectRequest.create = function(properties) {
            return new ConnectRequest(properties);
        };

        /**
         * Encodes the specified ConnectRequest message. Does not implicitly {@link user.ConnectRequest.verify|verify} messages.
         * @function encode
         * @memberof user.ConnectRequest
         * @static
         * @param {user.ConnectRequest.$Properties} message ConnectRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        ConnectRequest.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.deviceName != null && $Object.hasOwnProperty.call(message, "deviceName") && message.deviceName !== "")
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.deviceName);
            if (message.clientVersion != null && $Object.hasOwnProperty.call(message, "clientVersion") && message.clientVersion !== "")
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.clientVersion);
            if (message.packageType != null && $Object.hasOwnProperty.call(message, "packageType") && message.packageType !== 0)
                writer.uint32(/* id 3, wireType 0 =*/24).int32(message.packageType);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified ConnectRequest message, length delimited. Does not implicitly {@link user.ConnectRequest.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.ConnectRequest
         * @static
         * @param {user.ConnectRequest.$Properties} message ConnectRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        ConnectRequest.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a ConnectRequest message from the specified reader or buffer.
         * @function decode
         * @memberof user.ConnectRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.ConnectRequest & user.ConnectRequest.$Shape} ConnectRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        ConnectRequest.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.ConnectRequest();
            while (reader.pos < end) {
                let start = reader.pos;
                let tag = reader.tag();
                if (tag === _end) {
                    _end = $undefined;
                    break;
                }
                let wireType = tag & 7;
                switch (tag >>>= 3) {
                case 2: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.clientVersion = value;
                        else
                            delete message.clientVersion;
                        continue;
                    }
                case 1: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.deviceName = value;
                        else
                            delete message.deviceName;
                        continue;
                    }
                case 3: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.packageType = value;
                        else
                            delete message.packageType;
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
         * Decodes a ConnectRequest message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.ConnectRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.ConnectRequest & user.ConnectRequest.$Shape} ConnectRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        ConnectRequest.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a ConnectRequest message.
         * @function verify
         * @memberof user.ConnectRequest
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        ConnectRequest.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.clientVersion != null && $Object.hasOwnProperty.call(message, "clientVersion"))
                if (!$util.isString(message.clientVersion))
                    return "clientVersion: string expected";
            if (message.deviceName != null && $Object.hasOwnProperty.call(message, "deviceName"))
                if (!$util.isString(message.deviceName))
                    return "deviceName: string expected";
            if (message.packageType != null && $Object.hasOwnProperty.call(message, "packageType"))
                if (typeof message.packageType !== "number" || (message.packageType | 0) !== message.packageType)
                    return "packageType: enum value expected";
            return null;
        };

        /**
         * Creates a ConnectRequest message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.ConnectRequest
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.ConnectRequest} ConnectRequest
         */
        ConnectRequest.fromObject = function (object, _depth) {
            if (object instanceof $root.user.ConnectRequest)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.ConnectRequest: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.ConnectRequest();
            if (object.clientVersion != null)
                if (typeof object.clientVersion !== "string" || object.clientVersion.length)
                    message.clientVersion = $String(object.clientVersion);
            if (object.deviceName != null)
                if (typeof object.deviceName !== "string" || object.deviceName.length)
                    message.deviceName = $String(object.deviceName);
            if (object.packageType !== 0 && (typeof object.packageType !== "string" || $root.common.PackageType.Enum[object.packageType] !== 0))
                switch (object.packageType) {
                case "NONE":
                case 0:
                    message.packageType = 0;
                    break;
                default:
                    if (typeof object.packageType === "number" && (object.packageType | 0) === object.packageType)
                        message.packageType = object.packageType;
                }
            return message;
        };

        /**
         * Creates a plain object from a ConnectRequest message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.ConnectRequest
         * @static
         * @param {user.ConnectRequest} message ConnectRequest
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        ConnectRequest.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.deviceName = "";
                object.clientVersion = "";
                object.packageType = options.enums === $String ? "NONE" : 0;
            }
            if (message.deviceName != null && $Object.hasOwnProperty.call(message, "deviceName"))
                object.deviceName = message.deviceName;
            if (message.clientVersion != null && $Object.hasOwnProperty.call(message, "clientVersion"))
                object.clientVersion = message.clientVersion;
            if (message.packageType != null && $Object.hasOwnProperty.call(message, "packageType"))
                object.packageType = options.enums === $String ? $root.common.PackageType.Enum[message.packageType] === $undefined ? message.packageType : $root.common.PackageType.Enum[message.packageType] : message.packageType;
            return object;
        };

        /**
         * Converts this ConnectRequest to JSON.
         * @function toJSON
         * @memberof user.ConnectRequest
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        ConnectRequest.prototype.toJSON = function() {
            return ConnectRequest.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for ConnectRequest
         * @function getTypeUrl
         * @memberof user.ConnectRequest
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        ConnectRequest.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.ConnectRequest";
        };

        return ConnectRequest;
    })();

    user.ConnectResponse = (function() {

        /**
         * Properties of a ConnectResponse.
         * @typedef {Object} user.ConnectResponse.$Properties
         * @property {string|null} [clientId] ConnectResponse clientId
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a ConnectResponse.
         * @memberof user
         * @interface IConnectResponse
         * @augments user.ConnectResponse.$Properties
         * @deprecated Use user.ConnectResponse.$Properties instead.
         */

        /**
         * Shape of a ConnectResponse.
         * @typedef {user.ConnectResponse.$Properties} user.ConnectResponse.$Shape
         */

        /**
         * Constructs a new ConnectResponse.
         * @memberof user
         * @classdesc Represents a ConnectResponse.
         * @constructor
         * @param {user.ConnectResponse.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const ConnectResponse = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * ConnectResponse clientId.
         * @member {string} clientId
         * @memberof user.ConnectResponse
         * @instance
         */
        ConnectResponse.prototype.clientId = "";

        /**
         * Creates a new ConnectResponse instance using the specified properties.
         * @function create
         * @memberof user.ConnectResponse
         * @static
         * @param {user.ConnectResponse.$Properties=} [properties] Properties to set
         * @returns {user.ConnectResponse} ConnectResponse instance
         * @type {{
         *   (properties: user.ConnectResponse.$Shape): user.ConnectResponse & user.ConnectResponse.$Shape;
         *   (properties?: user.ConnectResponse.$Properties): user.ConnectResponse;
         * }}
         */
        ConnectResponse.create = function(properties) {
            return new ConnectResponse(properties);
        };

        /**
         * Encodes the specified ConnectResponse message. Does not implicitly {@link user.ConnectResponse.verify|verify} messages.
         * @function encode
         * @memberof user.ConnectResponse
         * @static
         * @param {user.ConnectResponse.$Properties} message ConnectResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        ConnectResponse.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.clientId != null && $Object.hasOwnProperty.call(message, "clientId") && message.clientId !== "")
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.clientId);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified ConnectResponse message, length delimited. Does not implicitly {@link user.ConnectResponse.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.ConnectResponse
         * @static
         * @param {user.ConnectResponse.$Properties} message ConnectResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        ConnectResponse.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a ConnectResponse message from the specified reader or buffer.
         * @function decode
         * @memberof user.ConnectResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.ConnectResponse & user.ConnectResponse.$Shape} ConnectResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        ConnectResponse.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.ConnectResponse();
            while (reader.pos < end) {
                let start = reader.pos;
                let tag = reader.tag();
                if (tag === _end) {
                    _end = $undefined;
                    break;
                }
                let wireType = tag & 7;
                switch (tag >>>= 3) {
                case 2: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.clientId = value;
                        else
                            delete message.clientId;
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
         * Decodes a ConnectResponse message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.ConnectResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.ConnectResponse & user.ConnectResponse.$Shape} ConnectResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        ConnectResponse.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a ConnectResponse message.
         * @function verify
         * @memberof user.ConnectResponse
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        ConnectResponse.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.clientId != null && $Object.hasOwnProperty.call(message, "clientId"))
                if (!$util.isString(message.clientId))
                    return "clientId: string expected";
            return null;
        };

        /**
         * Creates a ConnectResponse message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.ConnectResponse
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.ConnectResponse} ConnectResponse
         */
        ConnectResponse.fromObject = function (object, _depth) {
            if (object instanceof $root.user.ConnectResponse)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.ConnectResponse: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.ConnectResponse();
            if (object.clientId != null)
                if (typeof object.clientId !== "string" || object.clientId.length)
                    message.clientId = $String(object.clientId);
            return message;
        };

        /**
         * Creates a plain object from a ConnectResponse message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.ConnectResponse
         * @static
         * @param {user.ConnectResponse} message ConnectResponse
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        ConnectResponse.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults)
                object.clientId = "";
            if (message.clientId != null && $Object.hasOwnProperty.call(message, "clientId"))
                object.clientId = message.clientId;
            return object;
        };

        /**
         * Converts this ConnectResponse to JSON.
         * @function toJSON
         * @memberof user.ConnectResponse
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        ConnectResponse.prototype.toJSON = function() {
            return ConnectResponse.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for ConnectResponse
         * @function getTypeUrl
         * @memberof user.ConnectResponse
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        ConnectResponse.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.ConnectResponse";
        };

        return ConnectResponse;
    })();

    user.DisconnectRequest = (function() {

        /**
         * Properties of a DisconnectRequest.
         * @typedef {Object} user.DisconnectRequest.$Properties
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a DisconnectRequest.
         * @memberof user
         * @interface IDisconnectRequest
         * @augments user.DisconnectRequest.$Properties
         * @deprecated Use user.DisconnectRequest.$Properties instead.
         */

        /**
         * Shape of a DisconnectRequest.
         * @typedef {user.DisconnectRequest.$Properties} user.DisconnectRequest.$Shape
         */

        /**
         * Constructs a new DisconnectRequest.
         * @memberof user
         * @classdesc Represents a DisconnectRequest.
         * @constructor
         * @param {user.DisconnectRequest.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const DisconnectRequest = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * Creates a new DisconnectRequest instance using the specified properties.
         * @function create
         * @memberof user.DisconnectRequest
         * @static
         * @param {user.DisconnectRequest.$Properties=} [properties] Properties to set
         * @returns {user.DisconnectRequest} DisconnectRequest instance
         * @type {{
         *   (properties: user.DisconnectRequest.$Shape): user.DisconnectRequest & user.DisconnectRequest.$Shape;
         *   (properties?: user.DisconnectRequest.$Properties): user.DisconnectRequest;
         * }}
         */
        DisconnectRequest.create = function(properties) {
            return new DisconnectRequest(properties);
        };

        /**
         * Encodes the specified DisconnectRequest message. Does not implicitly {@link user.DisconnectRequest.verify|verify} messages.
         * @function encode
         * @memberof user.DisconnectRequest
         * @static
         * @param {user.DisconnectRequest.$Properties} message DisconnectRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        DisconnectRequest.encode = function (message, writer, _depth) {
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
         * Encodes the specified DisconnectRequest message, length delimited. Does not implicitly {@link user.DisconnectRequest.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.DisconnectRequest
         * @static
         * @param {user.DisconnectRequest.$Properties} message DisconnectRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        DisconnectRequest.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a DisconnectRequest message from the specified reader or buffer.
         * @function decode
         * @memberof user.DisconnectRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.DisconnectRequest & user.DisconnectRequest.$Shape} DisconnectRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        DisconnectRequest.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.DisconnectRequest();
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
         * Decodes a DisconnectRequest message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.DisconnectRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.DisconnectRequest & user.DisconnectRequest.$Shape} DisconnectRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        DisconnectRequest.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a DisconnectRequest message.
         * @function verify
         * @memberof user.DisconnectRequest
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        DisconnectRequest.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            return null;
        };

        /**
         * Creates a DisconnectRequest message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.DisconnectRequest
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.DisconnectRequest} DisconnectRequest
         */
        DisconnectRequest.fromObject = function (object, _depth) {
            if (object instanceof $root.user.DisconnectRequest)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.DisconnectRequest: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            return new $root.user.DisconnectRequest();
        };

        /**
         * Creates a plain object from a DisconnectRequest message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.DisconnectRequest
         * @static
         * @param {user.DisconnectRequest} message DisconnectRequest
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        DisconnectRequest.toObject = function () {
            return {};
        };

        /**
         * Converts this DisconnectRequest to JSON.
         * @function toJSON
         * @memberof user.DisconnectRequest
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        DisconnectRequest.prototype.toJSON = function() {
            return DisconnectRequest.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for DisconnectRequest
         * @function getTypeUrl
         * @memberof user.DisconnectRequest
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        DisconnectRequest.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.DisconnectRequest";
        };

        return DisconnectRequest;
    })();

    user.DisconnectResponse = (function() {

        /**
         * Properties of a DisconnectResponse.
         * @typedef {Object} user.DisconnectResponse.$Properties
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a DisconnectResponse.
         * @memberof user
         * @interface IDisconnectResponse
         * @augments user.DisconnectResponse.$Properties
         * @deprecated Use user.DisconnectResponse.$Properties instead.
         */

        /**
         * Shape of a DisconnectResponse.
         * @typedef {user.DisconnectResponse.$Properties} user.DisconnectResponse.$Shape
         */

        /**
         * Constructs a new DisconnectResponse.
         * @memberof user
         * @classdesc Represents a DisconnectResponse.
         * @constructor
         * @param {user.DisconnectResponse.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const DisconnectResponse = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * Creates a new DisconnectResponse instance using the specified properties.
         * @function create
         * @memberof user.DisconnectResponse
         * @static
         * @param {user.DisconnectResponse.$Properties=} [properties] Properties to set
         * @returns {user.DisconnectResponse} DisconnectResponse instance
         * @type {{
         *   (properties: user.DisconnectResponse.$Shape): user.DisconnectResponse & user.DisconnectResponse.$Shape;
         *   (properties?: user.DisconnectResponse.$Properties): user.DisconnectResponse;
         * }}
         */
        DisconnectResponse.create = function(properties) {
            return new DisconnectResponse(properties);
        };

        /**
         * Encodes the specified DisconnectResponse message. Does not implicitly {@link user.DisconnectResponse.verify|verify} messages.
         * @function encode
         * @memberof user.DisconnectResponse
         * @static
         * @param {user.DisconnectResponse.$Properties} message DisconnectResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        DisconnectResponse.encode = function (message, writer, _depth) {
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
         * Encodes the specified DisconnectResponse message, length delimited. Does not implicitly {@link user.DisconnectResponse.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.DisconnectResponse
         * @static
         * @param {user.DisconnectResponse.$Properties} message DisconnectResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        DisconnectResponse.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a DisconnectResponse message from the specified reader or buffer.
         * @function decode
         * @memberof user.DisconnectResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.DisconnectResponse & user.DisconnectResponse.$Shape} DisconnectResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        DisconnectResponse.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.DisconnectResponse();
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
         * Decodes a DisconnectResponse message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.DisconnectResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.DisconnectResponse & user.DisconnectResponse.$Shape} DisconnectResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        DisconnectResponse.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a DisconnectResponse message.
         * @function verify
         * @memberof user.DisconnectResponse
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        DisconnectResponse.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            return null;
        };

        /**
         * Creates a DisconnectResponse message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.DisconnectResponse
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.DisconnectResponse} DisconnectResponse
         */
        DisconnectResponse.fromObject = function (object, _depth) {
            if (object instanceof $root.user.DisconnectResponse)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.DisconnectResponse: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            return new $root.user.DisconnectResponse();
        };

        /**
         * Creates a plain object from a DisconnectResponse message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.DisconnectResponse
         * @static
         * @param {user.DisconnectResponse} message DisconnectResponse
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        DisconnectResponse.toObject = function () {
            return {};
        };

        /**
         * Converts this DisconnectResponse to JSON.
         * @function toJSON
         * @memberof user.DisconnectResponse
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        DisconnectResponse.prototype.toJSON = function() {
            return DisconnectResponse.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for DisconnectResponse
         * @function getTypeUrl
         * @memberof user.DisconnectResponse
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        DisconnectResponse.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.DisconnectResponse";
        };

        return DisconnectResponse;
    })();

    user.SignInRequest = (function() {

        /**
         * Properties of a SignInRequest.
         * @typedef {Object} user.SignInRequest.$Properties
         * @property {string|null} [signInId] SignInRequest signInId
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a SignInRequest.
         * @memberof user
         * @interface ISignInRequest
         * @augments user.SignInRequest.$Properties
         * @deprecated Use user.SignInRequest.$Properties instead.
         */

        /**
         * Shape of a SignInRequest.
         * @typedef {user.SignInRequest.$Properties} user.SignInRequest.$Shape
         */

        /**
         * Constructs a new SignInRequest.
         * @memberof user
         * @classdesc Represents a SignInRequest.
         * @constructor
         * @param {user.SignInRequest.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const SignInRequest = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * SignInRequest signInId.
         * @member {string} signInId
         * @memberof user.SignInRequest
         * @instance
         */
        SignInRequest.prototype.signInId = "";

        /**
         * Creates a new SignInRequest instance using the specified properties.
         * @function create
         * @memberof user.SignInRequest
         * @static
         * @param {user.SignInRequest.$Properties=} [properties] Properties to set
         * @returns {user.SignInRequest} SignInRequest instance
         * @type {{
         *   (properties: user.SignInRequest.$Shape): user.SignInRequest & user.SignInRequest.$Shape;
         *   (properties?: user.SignInRequest.$Properties): user.SignInRequest;
         * }}
         */
        SignInRequest.create = function(properties) {
            return new SignInRequest(properties);
        };

        /**
         * Encodes the specified SignInRequest message. Does not implicitly {@link user.SignInRequest.verify|verify} messages.
         * @function encode
         * @memberof user.SignInRequest
         * @static
         * @param {user.SignInRequest.$Properties} message SignInRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SignInRequest.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.signInId != null && $Object.hasOwnProperty.call(message, "signInId") && message.signInId !== "")
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.signInId);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified SignInRequest message, length delimited. Does not implicitly {@link user.SignInRequest.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.SignInRequest
         * @static
         * @param {user.SignInRequest.$Properties} message SignInRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SignInRequest.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a SignInRequest message from the specified reader or buffer.
         * @function decode
         * @memberof user.SignInRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.SignInRequest & user.SignInRequest.$Shape} SignInRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SignInRequest.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.SignInRequest();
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
                            message.signInId = value;
                        else
                            delete message.signInId;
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
         * Decodes a SignInRequest message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.SignInRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.SignInRequest & user.SignInRequest.$Shape} SignInRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SignInRequest.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a SignInRequest message.
         * @function verify
         * @memberof user.SignInRequest
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        SignInRequest.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.signInId != null && $Object.hasOwnProperty.call(message, "signInId"))
                if (!$util.isString(message.signInId))
                    return "signInId: string expected";
            return null;
        };

        /**
         * Creates a SignInRequest message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.SignInRequest
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.SignInRequest} SignInRequest
         */
        SignInRequest.fromObject = function (object, _depth) {
            if (object instanceof $root.user.SignInRequest)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.SignInRequest: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.SignInRequest();
            if (object.signInId != null)
                if (typeof object.signInId !== "string" || object.signInId.length)
                    message.signInId = $String(object.signInId);
            return message;
        };

        /**
         * Creates a plain object from a SignInRequest message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.SignInRequest
         * @static
         * @param {user.SignInRequest} message SignInRequest
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        SignInRequest.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults)
                object.signInId = "";
            if (message.signInId != null && $Object.hasOwnProperty.call(message, "signInId"))
                object.signInId = message.signInId;
            return object;
        };

        /**
         * Converts this SignInRequest to JSON.
         * @function toJSON
         * @memberof user.SignInRequest
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        SignInRequest.prototype.toJSON = function() {
            return SignInRequest.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for SignInRequest
         * @function getTypeUrl
         * @memberof user.SignInRequest
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        SignInRequest.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.SignInRequest";
        };

        return SignInRequest;
    })();

    user.SignInResponse = (function() {

        /**
         * Properties of a SignInResponse.
         * @typedef {Object} user.SignInResponse.$Properties
         * @property {string|null} [userId] SignInResponse userId
         * @property {string|null} [signInId] SignInResponse signInId
         * @property {user.CoinInfo.$Properties|null} [coinInfo] SignInResponse coinInfo
         * @property {user.RewardInfo.$Properties|null} [rewardInfo] SignInResponse rewardInfo
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a SignInResponse.
         * @memberof user
         * @interface ISignInResponse
         * @augments user.SignInResponse.$Properties
         * @deprecated Use user.SignInResponse.$Properties instead.
         */

        /**
         * Shape of a SignInResponse.
         * @typedef {user.SignInResponse.$Properties} user.SignInResponse.$Shape
         */

        /**
         * Constructs a new SignInResponse.
         * @memberof user
         * @classdesc Represents a SignInResponse.
         * @constructor
         * @param {user.SignInResponse.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const SignInResponse = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * SignInResponse userId.
         * @member {string} userId
         * @memberof user.SignInResponse
         * @instance
         */
        SignInResponse.prototype.userId = "";

        /**
         * SignInResponse signInId.
         * @member {string} signInId
         * @memberof user.SignInResponse
         * @instance
         */
        SignInResponse.prototype.signInId = "";

        /**
         * SignInResponse coinInfo.
         * @member {user.CoinInfo.$Properties|null|undefined} coinInfo
         * @memberof user.SignInResponse
         * @instance
         */
        SignInResponse.prototype.coinInfo = null;

        /**
         * SignInResponse rewardInfo.
         * @member {user.RewardInfo.$Properties|null|undefined} rewardInfo
         * @memberof user.SignInResponse
         * @instance
         */
        SignInResponse.prototype.rewardInfo = null;

        /**
         * Creates a new SignInResponse instance using the specified properties.
         * @function create
         * @memberof user.SignInResponse
         * @static
         * @param {user.SignInResponse.$Properties=} [properties] Properties to set
         * @returns {user.SignInResponse} SignInResponse instance
         * @type {{
         *   (properties: user.SignInResponse.$Shape): user.SignInResponse & user.SignInResponse.$Shape;
         *   (properties?: user.SignInResponse.$Properties): user.SignInResponse;
         * }}
         */
        SignInResponse.create = function(properties) {
            return new SignInResponse(properties);
        };

        /**
         * Encodes the specified SignInResponse message. Does not implicitly {@link user.SignInResponse.verify|verify} messages.
         * @function encode
         * @memberof user.SignInResponse
         * @static
         * @param {user.SignInResponse.$Properties} message SignInResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SignInResponse.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.signInId != null && $Object.hasOwnProperty.call(message, "signInId") && message.signInId !== "")
                writer.uint32(/* id 3, wireType 2 =*/26).string(message.signInId);
            if (message.coinInfo != null && $Object.hasOwnProperty.call(message, "coinInfo"))
                $root.user.CoinInfo.encode(message.coinInfo, writer.uint32(/* id 6, wireType 2 =*/50).fork(), _depth + 1).ldelim();
            if (message.userId != null && $Object.hasOwnProperty.call(message, "userId") && message.userId !== "")
                writer.uint32(/* id 7, wireType 2 =*/58).string(message.userId);
            if (message.rewardInfo != null && $Object.hasOwnProperty.call(message, "rewardInfo"))
                $root.user.RewardInfo.encode(message.rewardInfo, writer.uint32(/* id 10, wireType 2 =*/82).fork(), _depth + 1).ldelim();
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified SignInResponse message, length delimited. Does not implicitly {@link user.SignInResponse.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.SignInResponse
         * @static
         * @param {user.SignInResponse.$Properties} message SignInResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SignInResponse.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a SignInResponse message from the specified reader or buffer.
         * @function decode
         * @memberof user.SignInResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.SignInResponse & user.SignInResponse.$Shape} SignInResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SignInResponse.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.SignInResponse();
            while (reader.pos < end) {
                let start = reader.pos;
                let tag = reader.tag();
                if (tag === _end) {
                    _end = $undefined;
                    break;
                }
                let wireType = tag & 7;
                switch (tag >>>= 3) {
                case 7: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.userId = value;
                        else
                            delete message.userId;
                        continue;
                    }
                case 3: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.signInId = value;
                        else
                            delete message.signInId;
                        continue;
                    }
                case 6: {
                        if (wireType !== 2)
                            break;
                        message.coinInfo = $root.user.CoinInfo.decode(reader, reader.size(), $undefined, _depth + 1, message.coinInfo);
                        continue;
                    }
                case 10: {
                        if (wireType !== 2)
                            break;
                        message.rewardInfo = $root.user.RewardInfo.decode(reader, reader.size(), $undefined, _depth + 1, message.rewardInfo);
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
         * Decodes a SignInResponse message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.SignInResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.SignInResponse & user.SignInResponse.$Shape} SignInResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SignInResponse.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a SignInResponse message.
         * @function verify
         * @memberof user.SignInResponse
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        SignInResponse.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.userId != null && $Object.hasOwnProperty.call(message, "userId"))
                if (!$util.isString(message.userId))
                    return "userId: string expected";
            if (message.signInId != null && $Object.hasOwnProperty.call(message, "signInId"))
                if (!$util.isString(message.signInId))
                    return "signInId: string expected";
            if (message.coinInfo != null && $Object.hasOwnProperty.call(message, "coinInfo")) {
                let error = $root.user.CoinInfo.verify(message.coinInfo, _depth + 1);
                if (error)
                    return "coinInfo." + error;
            }
            if (message.rewardInfo != null && $Object.hasOwnProperty.call(message, "rewardInfo")) {
                let error = $root.user.RewardInfo.verify(message.rewardInfo, _depth + 1);
                if (error)
                    return "rewardInfo." + error;
            }
            return null;
        };

        /**
         * Creates a SignInResponse message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.SignInResponse
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.SignInResponse} SignInResponse
         */
        SignInResponse.fromObject = function (object, _depth) {
            if (object instanceof $root.user.SignInResponse)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.SignInResponse: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.SignInResponse();
            if (object.userId != null)
                if (typeof object.userId !== "string" || object.userId.length)
                    message.userId = $String(object.userId);
            if (object.signInId != null)
                if (typeof object.signInId !== "string" || object.signInId.length)
                    message.signInId = $String(object.signInId);
            if (object.coinInfo != null) {
                if (!$util.isObject(object.coinInfo))
                    throw $TypeError(".user.SignInResponse.coinInfo: object expected");
                message.coinInfo = $root.user.CoinInfo.fromObject(object.coinInfo, _depth + 1);
            }
            if (object.rewardInfo != null) {
                if (!$util.isObject(object.rewardInfo))
                    throw $TypeError(".user.SignInResponse.rewardInfo: object expected");
                message.rewardInfo = $root.user.RewardInfo.fromObject(object.rewardInfo, _depth + 1);
            }
            return message;
        };

        /**
         * Creates a plain object from a SignInResponse message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.SignInResponse
         * @static
         * @param {user.SignInResponse} message SignInResponse
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        SignInResponse.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.signInId = "";
                object.coinInfo = null;
                object.userId = "";
                object.rewardInfo = null;
            }
            if (message.signInId != null && $Object.hasOwnProperty.call(message, "signInId"))
                object.signInId = message.signInId;
            if (message.coinInfo != null && $Object.hasOwnProperty.call(message, "coinInfo"))
                object.coinInfo = $root.user.CoinInfo.toObject(message.coinInfo, options, _depth + 1);
            if (message.userId != null && $Object.hasOwnProperty.call(message, "userId"))
                object.userId = message.userId;
            if (message.rewardInfo != null && $Object.hasOwnProperty.call(message, "rewardInfo"))
                object.rewardInfo = $root.user.RewardInfo.toObject(message.rewardInfo, options, _depth + 1);
            return object;
        };

        /**
         * Converts this SignInResponse to JSON.
         * @function toJSON
         * @memberof user.SignInResponse
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        SignInResponse.prototype.toJSON = function() {
            return SignInResponse.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for SignInResponse
         * @function getTypeUrl
         * @memberof user.SignInResponse
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        SignInResponse.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.SignInResponse";
        };

        return SignInResponse;
    })();

    user.SignOutRequest = (function() {

        /**
         * Properties of a SignOutRequest.
         * @typedef {Object} user.SignOutRequest.$Properties
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a SignOutRequest.
         * @memberof user
         * @interface ISignOutRequest
         * @augments user.SignOutRequest.$Properties
         * @deprecated Use user.SignOutRequest.$Properties instead.
         */

        /**
         * Shape of a SignOutRequest.
         * @typedef {user.SignOutRequest.$Properties} user.SignOutRequest.$Shape
         */

        /**
         * Constructs a new SignOutRequest.
         * @memberof user
         * @classdesc Represents a SignOutRequest.
         * @constructor
         * @param {user.SignOutRequest.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const SignOutRequest = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * Creates a new SignOutRequest instance using the specified properties.
         * @function create
         * @memberof user.SignOutRequest
         * @static
         * @param {user.SignOutRequest.$Properties=} [properties] Properties to set
         * @returns {user.SignOutRequest} SignOutRequest instance
         * @type {{
         *   (properties: user.SignOutRequest.$Shape): user.SignOutRequest & user.SignOutRequest.$Shape;
         *   (properties?: user.SignOutRequest.$Properties): user.SignOutRequest;
         * }}
         */
        SignOutRequest.create = function(properties) {
            return new SignOutRequest(properties);
        };

        /**
         * Encodes the specified SignOutRequest message. Does not implicitly {@link user.SignOutRequest.verify|verify} messages.
         * @function encode
         * @memberof user.SignOutRequest
         * @static
         * @param {user.SignOutRequest.$Properties} message SignOutRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SignOutRequest.encode = function (message, writer, _depth) {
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
         * Encodes the specified SignOutRequest message, length delimited. Does not implicitly {@link user.SignOutRequest.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.SignOutRequest
         * @static
         * @param {user.SignOutRequest.$Properties} message SignOutRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SignOutRequest.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a SignOutRequest message from the specified reader or buffer.
         * @function decode
         * @memberof user.SignOutRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.SignOutRequest & user.SignOutRequest.$Shape} SignOutRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SignOutRequest.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.SignOutRequest();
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
         * Decodes a SignOutRequest message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.SignOutRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.SignOutRequest & user.SignOutRequest.$Shape} SignOutRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SignOutRequest.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a SignOutRequest message.
         * @function verify
         * @memberof user.SignOutRequest
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        SignOutRequest.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            return null;
        };

        /**
         * Creates a SignOutRequest message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.SignOutRequest
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.SignOutRequest} SignOutRequest
         */
        SignOutRequest.fromObject = function (object, _depth) {
            if (object instanceof $root.user.SignOutRequest)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.SignOutRequest: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            return new $root.user.SignOutRequest();
        };

        /**
         * Creates a plain object from a SignOutRequest message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.SignOutRequest
         * @static
         * @param {user.SignOutRequest} message SignOutRequest
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        SignOutRequest.toObject = function () {
            return {};
        };

        /**
         * Converts this SignOutRequest to JSON.
         * @function toJSON
         * @memberof user.SignOutRequest
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        SignOutRequest.prototype.toJSON = function() {
            return SignOutRequest.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for SignOutRequest
         * @function getTypeUrl
         * @memberof user.SignOutRequest
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        SignOutRequest.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.SignOutRequest";
        };

        return SignOutRequest;
    })();

    user.SignOutResponse = (function() {

        /**
         * Properties of a SignOutResponse.
         * @typedef {Object} user.SignOutResponse.$Properties
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a SignOutResponse.
         * @memberof user
         * @interface ISignOutResponse
         * @augments user.SignOutResponse.$Properties
         * @deprecated Use user.SignOutResponse.$Properties instead.
         */

        /**
         * Shape of a SignOutResponse.
         * @typedef {user.SignOutResponse.$Properties} user.SignOutResponse.$Shape
         */

        /**
         * Constructs a new SignOutResponse.
         * @memberof user
         * @classdesc Represents a SignOutResponse.
         * @constructor
         * @param {user.SignOutResponse.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const SignOutResponse = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * Creates a new SignOutResponse instance using the specified properties.
         * @function create
         * @memberof user.SignOutResponse
         * @static
         * @param {user.SignOutResponse.$Properties=} [properties] Properties to set
         * @returns {user.SignOutResponse} SignOutResponse instance
         * @type {{
         *   (properties: user.SignOutResponse.$Shape): user.SignOutResponse & user.SignOutResponse.$Shape;
         *   (properties?: user.SignOutResponse.$Properties): user.SignOutResponse;
         * }}
         */
        SignOutResponse.create = function(properties) {
            return new SignOutResponse(properties);
        };

        /**
         * Encodes the specified SignOutResponse message. Does not implicitly {@link user.SignOutResponse.verify|verify} messages.
         * @function encode
         * @memberof user.SignOutResponse
         * @static
         * @param {user.SignOutResponse.$Properties} message SignOutResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SignOutResponse.encode = function (message, writer, _depth) {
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
         * Encodes the specified SignOutResponse message, length delimited. Does not implicitly {@link user.SignOutResponse.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.SignOutResponse
         * @static
         * @param {user.SignOutResponse.$Properties} message SignOutResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SignOutResponse.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a SignOutResponse message from the specified reader or buffer.
         * @function decode
         * @memberof user.SignOutResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.SignOutResponse & user.SignOutResponse.$Shape} SignOutResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SignOutResponse.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.SignOutResponse();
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
         * Decodes a SignOutResponse message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.SignOutResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.SignOutResponse & user.SignOutResponse.$Shape} SignOutResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SignOutResponse.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a SignOutResponse message.
         * @function verify
         * @memberof user.SignOutResponse
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        SignOutResponse.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            return null;
        };

        /**
         * Creates a SignOutResponse message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.SignOutResponse
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.SignOutResponse} SignOutResponse
         */
        SignOutResponse.fromObject = function (object, _depth) {
            if (object instanceof $root.user.SignOutResponse)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.SignOutResponse: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            return new $root.user.SignOutResponse();
        };

        /**
         * Creates a plain object from a SignOutResponse message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.SignOutResponse
         * @static
         * @param {user.SignOutResponse} message SignOutResponse
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        SignOutResponse.toObject = function () {
            return {};
        };

        /**
         * Converts this SignOutResponse to JSON.
         * @function toJSON
         * @memberof user.SignOutResponse
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        SignOutResponse.prototype.toJSON = function() {
            return SignOutResponse.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for SignOutResponse
         * @function getTypeUrl
         * @memberof user.SignOutResponse
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        SignOutResponse.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.SignOutResponse";
        };

        return SignOutResponse;
    })();

    user.PingRequest = (function() {

        /**
         * Properties of a PingRequest.
         * @typedef {Object} user.PingRequest.$Properties
         * @property {boolean|null} [needUserInfo] PingRequest needUserInfo
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a PingRequest.
         * @memberof user
         * @interface IPingRequest
         * @augments user.PingRequest.$Properties
         * @deprecated Use user.PingRequest.$Properties instead.
         */

        /**
         * Shape of a PingRequest.
         * @typedef {user.PingRequest.$Properties} user.PingRequest.$Shape
         */

        /**
         * Constructs a new PingRequest.
         * @memberof user
         * @classdesc Represents a PingRequest.
         * @constructor
         * @param {user.PingRequest.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const PingRequest = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * PingRequest needUserInfo.
         * @member {boolean} needUserInfo
         * @memberof user.PingRequest
         * @instance
         */
        PingRequest.prototype.needUserInfo = false;

        /**
         * Creates a new PingRequest instance using the specified properties.
         * @function create
         * @memberof user.PingRequest
         * @static
         * @param {user.PingRequest.$Properties=} [properties] Properties to set
         * @returns {user.PingRequest} PingRequest instance
         * @type {{
         *   (properties: user.PingRequest.$Shape): user.PingRequest & user.PingRequest.$Shape;
         *   (properties?: user.PingRequest.$Properties): user.PingRequest;
         * }}
         */
        PingRequest.create = function(properties) {
            return new PingRequest(properties);
        };

        /**
         * Encodes the specified PingRequest message. Does not implicitly {@link user.PingRequest.verify|verify} messages.
         * @function encode
         * @memberof user.PingRequest
         * @static
         * @param {user.PingRequest.$Properties} message PingRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        PingRequest.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.needUserInfo != null && $Object.hasOwnProperty.call(message, "needUserInfo") && message.needUserInfo !== false)
                writer.uint32(/* id 2, wireType 0 =*/16).bool(message.needUserInfo);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified PingRequest message, length delimited. Does not implicitly {@link user.PingRequest.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.PingRequest
         * @static
         * @param {user.PingRequest.$Properties} message PingRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        PingRequest.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a PingRequest message from the specified reader or buffer.
         * @function decode
         * @memberof user.PingRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.PingRequest & user.PingRequest.$Shape} PingRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        PingRequest.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.PingRequest();
            while (reader.pos < end) {
                let start = reader.pos;
                let tag = reader.tag();
                if (tag === _end) {
                    _end = $undefined;
                    break;
                }
                let wireType = tag & 7;
                switch (tag >>>= 3) {
                case 2: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.bool())
                            message.needUserInfo = value;
                        else
                            delete message.needUserInfo;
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
         * Decodes a PingRequest message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.PingRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.PingRequest & user.PingRequest.$Shape} PingRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        PingRequest.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a PingRequest message.
         * @function verify
         * @memberof user.PingRequest
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        PingRequest.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.needUserInfo != null && $Object.hasOwnProperty.call(message, "needUserInfo"))
                if (typeof message.needUserInfo !== "boolean")
                    return "needUserInfo: boolean expected";
            return null;
        };

        /**
         * Creates a PingRequest message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.PingRequest
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.PingRequest} PingRequest
         */
        PingRequest.fromObject = function (object, _depth) {
            if (object instanceof $root.user.PingRequest)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.PingRequest: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.PingRequest();
            if (object.needUserInfo != null)
                if (object.needUserInfo)
                    message.needUserInfo = $Boolean(object.needUserInfo);
            return message;
        };

        /**
         * Creates a plain object from a PingRequest message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.PingRequest
         * @static
         * @param {user.PingRequest} message PingRequest
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        PingRequest.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults)
                object.needUserInfo = false;
            if (message.needUserInfo != null && $Object.hasOwnProperty.call(message, "needUserInfo"))
                object.needUserInfo = message.needUserInfo;
            return object;
        };

        /**
         * Converts this PingRequest to JSON.
         * @function toJSON
         * @memberof user.PingRequest
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        PingRequest.prototype.toJSON = function() {
            return PingRequest.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for PingRequest
         * @function getTypeUrl
         * @memberof user.PingRequest
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        PingRequest.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.PingRequest";
        };

        return PingRequest;
    })();

    user.PingResponse = (function() {

        /**
         * Properties of a PingResponse.
         * @typedef {Object} user.PingResponse.$Properties
         * @property {user.CoinInfo.$Properties|null} [coinInfo] PingResponse coinInfo
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a PingResponse.
         * @memberof user
         * @interface IPingResponse
         * @augments user.PingResponse.$Properties
         * @deprecated Use user.PingResponse.$Properties instead.
         */

        /**
         * Shape of a PingResponse.
         * @typedef {user.PingResponse.$Properties} user.PingResponse.$Shape
         */

        /**
         * Constructs a new PingResponse.
         * @memberof user
         * @classdesc Represents a PingResponse.
         * @constructor
         * @param {user.PingResponse.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const PingResponse = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * PingResponse coinInfo.
         * @member {user.CoinInfo.$Properties|null|undefined} coinInfo
         * @memberof user.PingResponse
         * @instance
         */
        PingResponse.prototype.coinInfo = null;

        /**
         * Creates a new PingResponse instance using the specified properties.
         * @function create
         * @memberof user.PingResponse
         * @static
         * @param {user.PingResponse.$Properties=} [properties] Properties to set
         * @returns {user.PingResponse} PingResponse instance
         * @type {{
         *   (properties: user.PingResponse.$Shape): user.PingResponse & user.PingResponse.$Shape;
         *   (properties?: user.PingResponse.$Properties): user.PingResponse;
         * }}
         */
        PingResponse.create = function(properties) {
            return new PingResponse(properties);
        };

        /**
         * Encodes the specified PingResponse message. Does not implicitly {@link user.PingResponse.verify|verify} messages.
         * @function encode
         * @memberof user.PingResponse
         * @static
         * @param {user.PingResponse.$Properties} message PingResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        PingResponse.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.coinInfo != null && $Object.hasOwnProperty.call(message, "coinInfo"))
                $root.user.CoinInfo.encode(message.coinInfo, writer.uint32(/* id 1, wireType 2 =*/10).fork(), _depth + 1).ldelim();
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified PingResponse message, length delimited. Does not implicitly {@link user.PingResponse.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.PingResponse
         * @static
         * @param {user.PingResponse.$Properties} message PingResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        PingResponse.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a PingResponse message from the specified reader or buffer.
         * @function decode
         * @memberof user.PingResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.PingResponse & user.PingResponse.$Shape} PingResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        PingResponse.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.PingResponse();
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
                        message.coinInfo = $root.user.CoinInfo.decode(reader, reader.size(), $undefined, _depth + 1, message.coinInfo);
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
         * Decodes a PingResponse message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.PingResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.PingResponse & user.PingResponse.$Shape} PingResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        PingResponse.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a PingResponse message.
         * @function verify
         * @memberof user.PingResponse
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        PingResponse.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.coinInfo != null && $Object.hasOwnProperty.call(message, "coinInfo")) {
                let error = $root.user.CoinInfo.verify(message.coinInfo, _depth + 1);
                if (error)
                    return "coinInfo." + error;
            }
            return null;
        };

        /**
         * Creates a PingResponse message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.PingResponse
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.PingResponse} PingResponse
         */
        PingResponse.fromObject = function (object, _depth) {
            if (object instanceof $root.user.PingResponse)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.PingResponse: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.PingResponse();
            if (object.coinInfo != null) {
                if (!$util.isObject(object.coinInfo))
                    throw $TypeError(".user.PingResponse.coinInfo: object expected");
                message.coinInfo = $root.user.CoinInfo.fromObject(object.coinInfo, _depth + 1);
            }
            return message;
        };

        /**
         * Creates a plain object from a PingResponse message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.PingResponse
         * @static
         * @param {user.PingResponse} message PingResponse
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        PingResponse.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults)
                object.coinInfo = null;
            if (message.coinInfo != null && $Object.hasOwnProperty.call(message, "coinInfo"))
                object.coinInfo = $root.user.CoinInfo.toObject(message.coinInfo, options, _depth + 1);
            return object;
        };

        /**
         * Converts this PingResponse to JSON.
         * @function toJSON
         * @memberof user.PingResponse
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        PingResponse.prototype.toJSON = function() {
            return PingResponse.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for PingResponse
         * @function getTypeUrl
         * @memberof user.PingResponse
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        PingResponse.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.PingResponse";
        };

        return PingResponse;
    })();

    user.UserDetailRequest = (function() {

        /**
         * Properties of a UserDetailRequest.
         * @typedef {Object} user.UserDetailRequest.$Properties
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a UserDetailRequest.
         * @memberof user
         * @interface IUserDetailRequest
         * @augments user.UserDetailRequest.$Properties
         * @deprecated Use user.UserDetailRequest.$Properties instead.
         */

        /**
         * Shape of a UserDetailRequest.
         * @typedef {user.UserDetailRequest.$Properties} user.UserDetailRequest.$Shape
         */

        /**
         * Constructs a new UserDetailRequest.
         * @memberof user
         * @classdesc Represents a UserDetailRequest.
         * @constructor
         * @param {user.UserDetailRequest.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const UserDetailRequest = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * Creates a new UserDetailRequest instance using the specified properties.
         * @function create
         * @memberof user.UserDetailRequest
         * @static
         * @param {user.UserDetailRequest.$Properties=} [properties] Properties to set
         * @returns {user.UserDetailRequest} UserDetailRequest instance
         * @type {{
         *   (properties: user.UserDetailRequest.$Shape): user.UserDetailRequest & user.UserDetailRequest.$Shape;
         *   (properties?: user.UserDetailRequest.$Properties): user.UserDetailRequest;
         * }}
         */
        UserDetailRequest.create = function(properties) {
            return new UserDetailRequest(properties);
        };

        /**
         * Encodes the specified UserDetailRequest message. Does not implicitly {@link user.UserDetailRequest.verify|verify} messages.
         * @function encode
         * @memberof user.UserDetailRequest
         * @static
         * @param {user.UserDetailRequest.$Properties} message UserDetailRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        UserDetailRequest.encode = function (message, writer, _depth) {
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
         * Encodes the specified UserDetailRequest message, length delimited. Does not implicitly {@link user.UserDetailRequest.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.UserDetailRequest
         * @static
         * @param {user.UserDetailRequest.$Properties} message UserDetailRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        UserDetailRequest.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a UserDetailRequest message from the specified reader or buffer.
         * @function decode
         * @memberof user.UserDetailRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.UserDetailRequest & user.UserDetailRequest.$Shape} UserDetailRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        UserDetailRequest.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.UserDetailRequest();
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
         * Decodes a UserDetailRequest message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.UserDetailRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.UserDetailRequest & user.UserDetailRequest.$Shape} UserDetailRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        UserDetailRequest.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a UserDetailRequest message.
         * @function verify
         * @memberof user.UserDetailRequest
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        UserDetailRequest.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            return null;
        };

        /**
         * Creates a UserDetailRequest message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.UserDetailRequest
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.UserDetailRequest} UserDetailRequest
         */
        UserDetailRequest.fromObject = function (object, _depth) {
            if (object instanceof $root.user.UserDetailRequest)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.UserDetailRequest: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            return new $root.user.UserDetailRequest();
        };

        /**
         * Creates a plain object from a UserDetailRequest message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.UserDetailRequest
         * @static
         * @param {user.UserDetailRequest} message UserDetailRequest
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        UserDetailRequest.toObject = function () {
            return {};
        };

        /**
         * Converts this UserDetailRequest to JSON.
         * @function toJSON
         * @memberof user.UserDetailRequest
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        UserDetailRequest.prototype.toJSON = function() {
            return UserDetailRequest.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for UserDetailRequest
         * @function getTypeUrl
         * @memberof user.UserDetailRequest
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        UserDetailRequest.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.UserDetailRequest";
        };

        return UserDetailRequest;
    })();

    user.UserDetailResponse = (function() {

        /**
         * Properties of a UserDetailResponse.
         * @typedef {Object} user.UserDetailResponse.$Properties
         * @property {user.CoinInfo.$Properties|null} [coinInfo] UserDetailResponse coinInfo
         * @property {user.RewardInfo.$Properties|null} [rewardInfo] UserDetailResponse rewardInfo
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a UserDetailResponse.
         * @memberof user
         * @interface IUserDetailResponse
         * @augments user.UserDetailResponse.$Properties
         * @deprecated Use user.UserDetailResponse.$Properties instead.
         */

        /**
         * Shape of a UserDetailResponse.
         * @typedef {user.UserDetailResponse.$Properties} user.UserDetailResponse.$Shape
         */

        /**
         * Constructs a new UserDetailResponse.
         * @memberof user
         * @classdesc Represents a UserDetailResponse.
         * @constructor
         * @param {user.UserDetailResponse.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const UserDetailResponse = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * UserDetailResponse coinInfo.
         * @member {user.CoinInfo.$Properties|null|undefined} coinInfo
         * @memberof user.UserDetailResponse
         * @instance
         */
        UserDetailResponse.prototype.coinInfo = null;

        /**
         * UserDetailResponse rewardInfo.
         * @member {user.RewardInfo.$Properties|null|undefined} rewardInfo
         * @memberof user.UserDetailResponse
         * @instance
         */
        UserDetailResponse.prototype.rewardInfo = null;

        /**
         * Creates a new UserDetailResponse instance using the specified properties.
         * @function create
         * @memberof user.UserDetailResponse
         * @static
         * @param {user.UserDetailResponse.$Properties=} [properties] Properties to set
         * @returns {user.UserDetailResponse} UserDetailResponse instance
         * @type {{
         *   (properties: user.UserDetailResponse.$Shape): user.UserDetailResponse & user.UserDetailResponse.$Shape;
         *   (properties?: user.UserDetailResponse.$Properties): user.UserDetailResponse;
         * }}
         */
        UserDetailResponse.create = function(properties) {
            return new UserDetailResponse(properties);
        };

        /**
         * Encodes the specified UserDetailResponse message. Does not implicitly {@link user.UserDetailResponse.verify|verify} messages.
         * @function encode
         * @memberof user.UserDetailResponse
         * @static
         * @param {user.UserDetailResponse.$Properties} message UserDetailResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        UserDetailResponse.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.coinInfo != null && $Object.hasOwnProperty.call(message, "coinInfo"))
                $root.user.CoinInfo.encode(message.coinInfo, writer.uint32(/* id 3, wireType 2 =*/26).fork(), _depth + 1).ldelim();
            if (message.rewardInfo != null && $Object.hasOwnProperty.call(message, "rewardInfo"))
                $root.user.RewardInfo.encode(message.rewardInfo, writer.uint32(/* id 6, wireType 2 =*/50).fork(), _depth + 1).ldelim();
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified UserDetailResponse message, length delimited. Does not implicitly {@link user.UserDetailResponse.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.UserDetailResponse
         * @static
         * @param {user.UserDetailResponse.$Properties} message UserDetailResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        UserDetailResponse.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a UserDetailResponse message from the specified reader or buffer.
         * @function decode
         * @memberof user.UserDetailResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.UserDetailResponse & user.UserDetailResponse.$Shape} UserDetailResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        UserDetailResponse.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.UserDetailResponse();
            while (reader.pos < end) {
                let start = reader.pos;
                let tag = reader.tag();
                if (tag === _end) {
                    _end = $undefined;
                    break;
                }
                let wireType = tag & 7;
                switch (tag >>>= 3) {
                case 3: {
                        if (wireType !== 2)
                            break;
                        message.coinInfo = $root.user.CoinInfo.decode(reader, reader.size(), $undefined, _depth + 1, message.coinInfo);
                        continue;
                    }
                case 6: {
                        if (wireType !== 2)
                            break;
                        message.rewardInfo = $root.user.RewardInfo.decode(reader, reader.size(), $undefined, _depth + 1, message.rewardInfo);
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
         * Decodes a UserDetailResponse message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.UserDetailResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.UserDetailResponse & user.UserDetailResponse.$Shape} UserDetailResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        UserDetailResponse.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a UserDetailResponse message.
         * @function verify
         * @memberof user.UserDetailResponse
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        UserDetailResponse.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.coinInfo != null && $Object.hasOwnProperty.call(message, "coinInfo")) {
                let error = $root.user.CoinInfo.verify(message.coinInfo, _depth + 1);
                if (error)
                    return "coinInfo." + error;
            }
            if (message.rewardInfo != null && $Object.hasOwnProperty.call(message, "rewardInfo")) {
                let error = $root.user.RewardInfo.verify(message.rewardInfo, _depth + 1);
                if (error)
                    return "rewardInfo." + error;
            }
            return null;
        };

        /**
         * Creates a UserDetailResponse message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.UserDetailResponse
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.UserDetailResponse} UserDetailResponse
         */
        UserDetailResponse.fromObject = function (object, _depth) {
            if (object instanceof $root.user.UserDetailResponse)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.UserDetailResponse: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.UserDetailResponse();
            if (object.coinInfo != null) {
                if (!$util.isObject(object.coinInfo))
                    throw $TypeError(".user.UserDetailResponse.coinInfo: object expected");
                message.coinInfo = $root.user.CoinInfo.fromObject(object.coinInfo, _depth + 1);
            }
            if (object.rewardInfo != null) {
                if (!$util.isObject(object.rewardInfo))
                    throw $TypeError(".user.UserDetailResponse.rewardInfo: object expected");
                message.rewardInfo = $root.user.RewardInfo.fromObject(object.rewardInfo, _depth + 1);
            }
            return message;
        };

        /**
         * Creates a plain object from a UserDetailResponse message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.UserDetailResponse
         * @static
         * @param {user.UserDetailResponse} message UserDetailResponse
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        UserDetailResponse.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.coinInfo = null;
                object.rewardInfo = null;
            }
            if (message.coinInfo != null && $Object.hasOwnProperty.call(message, "coinInfo"))
                object.coinInfo = $root.user.CoinInfo.toObject(message.coinInfo, options, _depth + 1);
            if (message.rewardInfo != null && $Object.hasOwnProperty.call(message, "rewardInfo"))
                object.rewardInfo = $root.user.RewardInfo.toObject(message.rewardInfo, options, _depth + 1);
            return object;
        };

        /**
         * Converts this UserDetailResponse to JSON.
         * @function toJSON
         * @memberof user.UserDetailResponse
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        UserDetailResponse.prototype.toJSON = function() {
            return UserDetailResponse.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for UserDetailResponse
         * @function getTypeUrl
         * @memberof user.UserDetailResponse
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        UserDetailResponse.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.UserDetailResponse";
        };

        return UserDetailResponse;
    })();

    user.CoinInfo = (function() {

        /**
         * Properties of a CoinInfo.
         * @typedef {Object} user.CoinInfo.$Properties
         * @property {number|null} [coin] CoinInfo coin
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a CoinInfo.
         * @memberof user
         * @interface ICoinInfo
         * @augments user.CoinInfo.$Properties
         * @deprecated Use user.CoinInfo.$Properties instead.
         */

        /**
         * Shape of a CoinInfo.
         * @typedef {user.CoinInfo.$Properties} user.CoinInfo.$Shape
         */

        /**
         * Constructs a new CoinInfo.
         * @memberof user
         * @classdesc Represents a CoinInfo.
         * @constructor
         * @param {user.CoinInfo.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const CoinInfo = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * CoinInfo coin.
         * @member {number} coin
         * @memberof user.CoinInfo
         * @instance
         */
        CoinInfo.prototype.coin = 0;

        /**
         * Creates a new CoinInfo instance using the specified properties.
         * @function create
         * @memberof user.CoinInfo
         * @static
         * @param {user.CoinInfo.$Properties=} [properties] Properties to set
         * @returns {user.CoinInfo} CoinInfo instance
         * @type {{
         *   (properties: user.CoinInfo.$Shape): user.CoinInfo & user.CoinInfo.$Shape;
         *   (properties?: user.CoinInfo.$Properties): user.CoinInfo;
         * }}
         */
        CoinInfo.create = function(properties) {
            return new CoinInfo(properties);
        };

        /**
         * Encodes the specified CoinInfo message. Does not implicitly {@link user.CoinInfo.verify|verify} messages.
         * @function encode
         * @memberof user.CoinInfo
         * @static
         * @param {user.CoinInfo.$Properties} message CoinInfo message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        CoinInfo.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.coin != null && $Object.hasOwnProperty.call(message, "coin") && !$Object.is(message.coin, 0))
                writer.uint32(/* id 1, wireType 1 =*/9).double(message.coin);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified CoinInfo message, length delimited. Does not implicitly {@link user.CoinInfo.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.CoinInfo
         * @static
         * @param {user.CoinInfo.$Properties} message CoinInfo message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        CoinInfo.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a CoinInfo message from the specified reader or buffer.
         * @function decode
         * @memberof user.CoinInfo
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.CoinInfo & user.CoinInfo.$Shape} CoinInfo
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        CoinInfo.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.CoinInfo();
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
                        if (wireType !== 1)
                            break;
                        if (!$Object.is(value = reader.double(), 0))
                            message.coin = value;
                        else
                            delete message.coin;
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
         * Decodes a CoinInfo message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.CoinInfo
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.CoinInfo & user.CoinInfo.$Shape} CoinInfo
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        CoinInfo.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a CoinInfo message.
         * @function verify
         * @memberof user.CoinInfo
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        CoinInfo.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.coin != null && $Object.hasOwnProperty.call(message, "coin"))
                if (typeof message.coin !== "number")
                    return "coin: number expected";
            return null;
        };

        /**
         * Creates a CoinInfo message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.CoinInfo
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.CoinInfo} CoinInfo
         */
        CoinInfo.fromObject = function (object, _depth) {
            if (object instanceof $root.user.CoinInfo)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.CoinInfo: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.CoinInfo();
            if (object.coin != null)
                if (!$Object.is($Number(object.coin), 0))
                    message.coin = $Number(object.coin);
            return message;
        };

        /**
         * Creates a plain object from a CoinInfo message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.CoinInfo
         * @static
         * @param {user.CoinInfo} message CoinInfo
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        CoinInfo.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults)
                object.coin = 0;
            if (message.coin != null && $Object.hasOwnProperty.call(message, "coin"))
                object.coin = options.json && !$isFinite(message.coin) ? $String(message.coin) : message.coin;
            return object;
        };

        /**
         * Converts this CoinInfo to JSON.
         * @function toJSON
         * @memberof user.CoinInfo
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        CoinInfo.prototype.toJSON = function() {
            return CoinInfo.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for CoinInfo
         * @function getTypeUrl
         * @memberof user.CoinInfo
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        CoinInfo.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.CoinInfo";
        };

        return CoinInfo;
    })();

    user.RewardInfo = (function() {

        /**
         * Properties of a RewardInfo.
         * @typedef {Object} user.RewardInfo.$Properties
         * @property {string|null} [invitationCode] RewardInfo invitationCode
         * @property {number|null} [invitedCount] RewardInfo invitedCount
         * @property {boolean|null} [hasBoundInvitationCode] RewardInfo hasBoundInvitationCode
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a RewardInfo.
         * @memberof user
         * @interface IRewardInfo
         * @augments user.RewardInfo.$Properties
         * @deprecated Use user.RewardInfo.$Properties instead.
         */

        /**
         * Shape of a RewardInfo.
         * @typedef {user.RewardInfo.$Properties} user.RewardInfo.$Shape
         */

        /**
         * Constructs a new RewardInfo.
         * @memberof user
         * @classdesc Represents a RewardInfo.
         * @constructor
         * @param {user.RewardInfo.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const RewardInfo = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * RewardInfo invitationCode.
         * @member {string} invitationCode
         * @memberof user.RewardInfo
         * @instance
         */
        RewardInfo.prototype.invitationCode = "";

        /**
         * RewardInfo invitedCount.
         * @member {number} invitedCount
         * @memberof user.RewardInfo
         * @instance
         */
        RewardInfo.prototype.invitedCount = 0;

        /**
         * RewardInfo hasBoundInvitationCode.
         * @member {boolean} hasBoundInvitationCode
         * @memberof user.RewardInfo
         * @instance
         */
        RewardInfo.prototype.hasBoundInvitationCode = false;

        /**
         * Creates a new RewardInfo instance using the specified properties.
         * @function create
         * @memberof user.RewardInfo
         * @static
         * @param {user.RewardInfo.$Properties=} [properties] Properties to set
         * @returns {user.RewardInfo} RewardInfo instance
         * @type {{
         *   (properties: user.RewardInfo.$Shape): user.RewardInfo & user.RewardInfo.$Shape;
         *   (properties?: user.RewardInfo.$Properties): user.RewardInfo;
         * }}
         */
        RewardInfo.create = function(properties) {
            return new RewardInfo(properties);
        };

        /**
         * Encodes the specified RewardInfo message. Does not implicitly {@link user.RewardInfo.verify|verify} messages.
         * @function encode
         * @memberof user.RewardInfo
         * @static
         * @param {user.RewardInfo.$Properties} message RewardInfo message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        RewardInfo.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.invitationCode != null && $Object.hasOwnProperty.call(message, "invitationCode") && message.invitationCode !== "")
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.invitationCode);
            if (message.invitedCount != null && $Object.hasOwnProperty.call(message, "invitedCount") && message.invitedCount !== 0)
                writer.uint32(/* id 2, wireType 0 =*/16).int32(message.invitedCount);
            if (message.hasBoundInvitationCode != null && $Object.hasOwnProperty.call(message, "hasBoundInvitationCode") && message.hasBoundInvitationCode !== false)
                writer.uint32(/* id 3, wireType 0 =*/24).bool(message.hasBoundInvitationCode);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified RewardInfo message, length delimited. Does not implicitly {@link user.RewardInfo.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.RewardInfo
         * @static
         * @param {user.RewardInfo.$Properties} message RewardInfo message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        RewardInfo.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a RewardInfo message from the specified reader or buffer.
         * @function decode
         * @memberof user.RewardInfo
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.RewardInfo & user.RewardInfo.$Shape} RewardInfo
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        RewardInfo.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.RewardInfo();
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
                            message.invitationCode = value;
                        else
                            delete message.invitationCode;
                        continue;
                    }
                case 2: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.invitedCount = value;
                        else
                            delete message.invitedCount;
                        continue;
                    }
                case 3: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.bool())
                            message.hasBoundInvitationCode = value;
                        else
                            delete message.hasBoundInvitationCode;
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
         * Decodes a RewardInfo message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.RewardInfo
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.RewardInfo & user.RewardInfo.$Shape} RewardInfo
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        RewardInfo.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a RewardInfo message.
         * @function verify
         * @memberof user.RewardInfo
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        RewardInfo.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.invitationCode != null && $Object.hasOwnProperty.call(message, "invitationCode"))
                if (!$util.isString(message.invitationCode))
                    return "invitationCode: string expected";
            if (message.invitedCount != null && $Object.hasOwnProperty.call(message, "invitedCount"))
                if (!$util.isInteger(message.invitedCount))
                    return "invitedCount: integer expected";
            if (message.hasBoundInvitationCode != null && $Object.hasOwnProperty.call(message, "hasBoundInvitationCode"))
                if (typeof message.hasBoundInvitationCode !== "boolean")
                    return "hasBoundInvitationCode: boolean expected";
            return null;
        };

        /**
         * Creates a RewardInfo message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.RewardInfo
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.RewardInfo} RewardInfo
         */
        RewardInfo.fromObject = function (object, _depth) {
            if (object instanceof $root.user.RewardInfo)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.RewardInfo: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.RewardInfo();
            if (object.invitationCode != null)
                if (typeof object.invitationCode !== "string" || object.invitationCode.length)
                    message.invitationCode = $String(object.invitationCode);
            if (object.invitedCount != null)
                if ($Number(object.invitedCount) !== 0)
                    message.invitedCount = object.invitedCount | 0;
            if (object.hasBoundInvitationCode != null)
                if (object.hasBoundInvitationCode)
                    message.hasBoundInvitationCode = $Boolean(object.hasBoundInvitationCode);
            return message;
        };

        /**
         * Creates a plain object from a RewardInfo message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.RewardInfo
         * @static
         * @param {user.RewardInfo} message RewardInfo
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        RewardInfo.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.invitationCode = "";
                object.invitedCount = 0;
                object.hasBoundInvitationCode = false;
            }
            if (message.invitationCode != null && $Object.hasOwnProperty.call(message, "invitationCode"))
                object.invitationCode = message.invitationCode;
            if (message.invitedCount != null && $Object.hasOwnProperty.call(message, "invitedCount"))
                object.invitedCount = message.invitedCount;
            if (message.hasBoundInvitationCode != null && $Object.hasOwnProperty.call(message, "hasBoundInvitationCode"))
                object.hasBoundInvitationCode = message.hasBoundInvitationCode;
            return object;
        };

        /**
         * Converts this RewardInfo to JSON.
         * @function toJSON
         * @memberof user.RewardInfo
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        RewardInfo.prototype.toJSON = function() {
            return RewardInfo.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for RewardInfo
         * @function getTypeUrl
         * @memberof user.RewardInfo
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        RewardInfo.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.RewardInfo";
        };

        return RewardInfo;
    })();

    user.RewardEntity = (function() {

        /**
         * Properties of a RewardEntity.
         * @typedef {Object} user.RewardEntity.$Properties
         * @property {number|null} [coin] RewardEntity coin
         * @property {number|null} [voucher] RewardEntity voucher
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a RewardEntity.
         * @memberof user
         * @interface IRewardEntity
         * @augments user.RewardEntity.$Properties
         * @deprecated Use user.RewardEntity.$Properties instead.
         */

        /**
         * Shape of a RewardEntity.
         * @typedef {user.RewardEntity.$Properties} user.RewardEntity.$Shape
         */

        /**
         * Constructs a new RewardEntity.
         * @memberof user
         * @classdesc Represents a RewardEntity.
         * @constructor
         * @param {user.RewardEntity.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const RewardEntity = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * RewardEntity coin.
         * @member {number} coin
         * @memberof user.RewardEntity
         * @instance
         */
        RewardEntity.prototype.coin = 0;

        /**
         * RewardEntity voucher.
         * @member {number} voucher
         * @memberof user.RewardEntity
         * @instance
         */
        RewardEntity.prototype.voucher = 0;

        /**
         * Creates a new RewardEntity instance using the specified properties.
         * @function create
         * @memberof user.RewardEntity
         * @static
         * @param {user.RewardEntity.$Properties=} [properties] Properties to set
         * @returns {user.RewardEntity} RewardEntity instance
         * @type {{
         *   (properties: user.RewardEntity.$Shape): user.RewardEntity & user.RewardEntity.$Shape;
         *   (properties?: user.RewardEntity.$Properties): user.RewardEntity;
         * }}
         */
        RewardEntity.create = function(properties) {
            return new RewardEntity(properties);
        };

        /**
         * Encodes the specified RewardEntity message. Does not implicitly {@link user.RewardEntity.verify|verify} messages.
         * @function encode
         * @memberof user.RewardEntity
         * @static
         * @param {user.RewardEntity.$Properties} message RewardEntity message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        RewardEntity.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.coin != null && $Object.hasOwnProperty.call(message, "coin") && !$Object.is(message.coin, 0))
                writer.uint32(/* id 1, wireType 5 =*/13).float(message.coin);
            if (message.voucher != null && $Object.hasOwnProperty.call(message, "voucher") && message.voucher !== 0)
                writer.uint32(/* id 2, wireType 0 =*/16).int32(message.voucher);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified RewardEntity message, length delimited. Does not implicitly {@link user.RewardEntity.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.RewardEntity
         * @static
         * @param {user.RewardEntity.$Properties} message RewardEntity message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        RewardEntity.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a RewardEntity message from the specified reader or buffer.
         * @function decode
         * @memberof user.RewardEntity
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.RewardEntity & user.RewardEntity.$Shape} RewardEntity
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        RewardEntity.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.RewardEntity();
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
                        if (wireType !== 5)
                            break;
                        if (!$Object.is(value = reader.float(), 0))
                            message.coin = value;
                        else
                            delete message.coin;
                        continue;
                    }
                case 2: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.voucher = value;
                        else
                            delete message.voucher;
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
         * Decodes a RewardEntity message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.RewardEntity
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.RewardEntity & user.RewardEntity.$Shape} RewardEntity
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        RewardEntity.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a RewardEntity message.
         * @function verify
         * @memberof user.RewardEntity
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        RewardEntity.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.coin != null && $Object.hasOwnProperty.call(message, "coin"))
                if (typeof message.coin !== "number")
                    return "coin: number expected";
            if (message.voucher != null && $Object.hasOwnProperty.call(message, "voucher"))
                if (!$util.isInteger(message.voucher))
                    return "voucher: integer expected";
            return null;
        };

        /**
         * Creates a RewardEntity message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.RewardEntity
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.RewardEntity} RewardEntity
         */
        RewardEntity.fromObject = function (object, _depth) {
            if (object instanceof $root.user.RewardEntity)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.RewardEntity: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.RewardEntity();
            if (object.coin != null)
                if (!$Object.is($Number(object.coin), 0))
                    message.coin = $Number(object.coin);
            if (object.voucher != null)
                if ($Number(object.voucher) !== 0)
                    message.voucher = object.voucher | 0;
            return message;
        };

        /**
         * Creates a plain object from a RewardEntity message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.RewardEntity
         * @static
         * @param {user.RewardEntity} message RewardEntity
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        RewardEntity.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.coin = 0;
                object.voucher = 0;
            }
            if (message.coin != null && $Object.hasOwnProperty.call(message, "coin"))
                object.coin = options.json && !$isFinite(message.coin) ? $String(message.coin) : message.coin;
            if (message.voucher != null && $Object.hasOwnProperty.call(message, "voucher"))
                object.voucher = message.voucher;
            return object;
        };

        /**
         * Converts this RewardEntity to JSON.
         * @function toJSON
         * @memberof user.RewardEntity
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        RewardEntity.prototype.toJSON = function() {
            return RewardEntity.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for RewardEntity
         * @function getTypeUrl
         * @memberof user.RewardEntity
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        RewardEntity.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.RewardEntity";
        };

        return RewardEntity;
    })();

    user.ExchangeRewardRequest = (function() {

        /**
         * Properties of an ExchangeRewardRequest.
         * @typedef {Object} user.ExchangeRewardRequest.$Properties
         * @property {string|null} [invitationCode] ExchangeRewardRequest invitationCode
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of an ExchangeRewardRequest.
         * @memberof user
         * @interface IExchangeRewardRequest
         * @augments user.ExchangeRewardRequest.$Properties
         * @deprecated Use user.ExchangeRewardRequest.$Properties instead.
         */

        /**
         * Shape of an ExchangeRewardRequest.
         * @typedef {user.ExchangeRewardRequest.$Properties} user.ExchangeRewardRequest.$Shape
         */

        /**
         * Constructs a new ExchangeRewardRequest.
         * @memberof user
         * @classdesc Represents an ExchangeRewardRequest.
         * @constructor
         * @param {user.ExchangeRewardRequest.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const ExchangeRewardRequest = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * ExchangeRewardRequest invitationCode.
         * @member {string} invitationCode
         * @memberof user.ExchangeRewardRequest
         * @instance
         */
        ExchangeRewardRequest.prototype.invitationCode = "";

        /**
         * Creates a new ExchangeRewardRequest instance using the specified properties.
         * @function create
         * @memberof user.ExchangeRewardRequest
         * @static
         * @param {user.ExchangeRewardRequest.$Properties=} [properties] Properties to set
         * @returns {user.ExchangeRewardRequest} ExchangeRewardRequest instance
         * @type {{
         *   (properties: user.ExchangeRewardRequest.$Shape): user.ExchangeRewardRequest & user.ExchangeRewardRequest.$Shape;
         *   (properties?: user.ExchangeRewardRequest.$Properties): user.ExchangeRewardRequest;
         * }}
         */
        ExchangeRewardRequest.create = function(properties) {
            return new ExchangeRewardRequest(properties);
        };

        /**
         * Encodes the specified ExchangeRewardRequest message. Does not implicitly {@link user.ExchangeRewardRequest.verify|verify} messages.
         * @function encode
         * @memberof user.ExchangeRewardRequest
         * @static
         * @param {user.ExchangeRewardRequest.$Properties} message ExchangeRewardRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        ExchangeRewardRequest.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.invitationCode != null && $Object.hasOwnProperty.call(message, "invitationCode") && message.invitationCode !== "")
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.invitationCode);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified ExchangeRewardRequest message, length delimited. Does not implicitly {@link user.ExchangeRewardRequest.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.ExchangeRewardRequest
         * @static
         * @param {user.ExchangeRewardRequest.$Properties} message ExchangeRewardRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        ExchangeRewardRequest.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes an ExchangeRewardRequest message from the specified reader or buffer.
         * @function decode
         * @memberof user.ExchangeRewardRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.ExchangeRewardRequest & user.ExchangeRewardRequest.$Shape} ExchangeRewardRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        ExchangeRewardRequest.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.ExchangeRewardRequest();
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
                            message.invitationCode = value;
                        else
                            delete message.invitationCode;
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
         * Decodes an ExchangeRewardRequest message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.ExchangeRewardRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.ExchangeRewardRequest & user.ExchangeRewardRequest.$Shape} ExchangeRewardRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        ExchangeRewardRequest.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies an ExchangeRewardRequest message.
         * @function verify
         * @memberof user.ExchangeRewardRequest
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        ExchangeRewardRequest.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.invitationCode != null && $Object.hasOwnProperty.call(message, "invitationCode"))
                if (!$util.isString(message.invitationCode))
                    return "invitationCode: string expected";
            return null;
        };

        /**
         * Creates an ExchangeRewardRequest message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.ExchangeRewardRequest
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.ExchangeRewardRequest} ExchangeRewardRequest
         */
        ExchangeRewardRequest.fromObject = function (object, _depth) {
            if (object instanceof $root.user.ExchangeRewardRequest)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.ExchangeRewardRequest: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.ExchangeRewardRequest();
            if (object.invitationCode != null)
                if (typeof object.invitationCode !== "string" || object.invitationCode.length)
                    message.invitationCode = $String(object.invitationCode);
            return message;
        };

        /**
         * Creates a plain object from an ExchangeRewardRequest message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.ExchangeRewardRequest
         * @static
         * @param {user.ExchangeRewardRequest} message ExchangeRewardRequest
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        ExchangeRewardRequest.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults)
                object.invitationCode = "";
            if (message.invitationCode != null && $Object.hasOwnProperty.call(message, "invitationCode"))
                object.invitationCode = message.invitationCode;
            return object;
        };

        /**
         * Converts this ExchangeRewardRequest to JSON.
         * @function toJSON
         * @memberof user.ExchangeRewardRequest
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        ExchangeRewardRequest.prototype.toJSON = function() {
            return ExchangeRewardRequest.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for ExchangeRewardRequest
         * @function getTypeUrl
         * @memberof user.ExchangeRewardRequest
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        ExchangeRewardRequest.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.ExchangeRewardRequest";
        };

        return ExchangeRewardRequest;
    })();

    user.ExchangeRewardResponse = (function() {

        /**
         * Properties of an ExchangeRewardResponse.
         * @typedef {Object} user.ExchangeRewardResponse.$Properties
         * @property {user.CoinInfo.$Properties|null} [coinInfo] ExchangeRewardResponse coinInfo
         * @property {user.RewardInfo.$Properties|null} [rewardInfo] ExchangeRewardResponse rewardInfo
         * @property {Array.<user.RewardEntity.$Properties>|null} [rewardEntities] ExchangeRewardResponse rewardEntities
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of an ExchangeRewardResponse.
         * @memberof user
         * @interface IExchangeRewardResponse
         * @augments user.ExchangeRewardResponse.$Properties
         * @deprecated Use user.ExchangeRewardResponse.$Properties instead.
         */

        /**
         * Shape of an ExchangeRewardResponse.
         * @typedef {user.ExchangeRewardResponse.$Properties} user.ExchangeRewardResponse.$Shape
         */

        /**
         * Constructs a new ExchangeRewardResponse.
         * @memberof user
         * @classdesc Represents an ExchangeRewardResponse.
         * @constructor
         * @param {user.ExchangeRewardResponse.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const ExchangeRewardResponse = function (properties) {
            this.rewardEntities = [];
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * ExchangeRewardResponse coinInfo.
         * @member {user.CoinInfo.$Properties|null|undefined} coinInfo
         * @memberof user.ExchangeRewardResponse
         * @instance
         */
        ExchangeRewardResponse.prototype.coinInfo = null;

        /**
         * ExchangeRewardResponse rewardInfo.
         * @member {user.RewardInfo.$Properties|null|undefined} rewardInfo
         * @memberof user.ExchangeRewardResponse
         * @instance
         */
        ExchangeRewardResponse.prototype.rewardInfo = null;

        /**
         * ExchangeRewardResponse rewardEntities.
         * @member {Array.<user.RewardEntity.$Properties>} rewardEntities
         * @memberof user.ExchangeRewardResponse
         * @instance
         */
        ExchangeRewardResponse.prototype.rewardEntities = $util.emptyArray;

        /**
         * Creates a new ExchangeRewardResponse instance using the specified properties.
         * @function create
         * @memberof user.ExchangeRewardResponse
         * @static
         * @param {user.ExchangeRewardResponse.$Properties=} [properties] Properties to set
         * @returns {user.ExchangeRewardResponse} ExchangeRewardResponse instance
         * @type {{
         *   (properties: user.ExchangeRewardResponse.$Shape): user.ExchangeRewardResponse & user.ExchangeRewardResponse.$Shape;
         *   (properties?: user.ExchangeRewardResponse.$Properties): user.ExchangeRewardResponse;
         * }}
         */
        ExchangeRewardResponse.create = function(properties) {
            return new ExchangeRewardResponse(properties);
        };

        /**
         * Encodes the specified ExchangeRewardResponse message. Does not implicitly {@link user.ExchangeRewardResponse.verify|verify} messages.
         * @function encode
         * @memberof user.ExchangeRewardResponse
         * @static
         * @param {user.ExchangeRewardResponse.$Properties} message ExchangeRewardResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        ExchangeRewardResponse.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.coinInfo != null && $Object.hasOwnProperty.call(message, "coinInfo"))
                $root.user.CoinInfo.encode(message.coinInfo, writer.uint32(/* id 2, wireType 2 =*/18).fork(), _depth + 1).ldelim();
            if (message.rewardInfo != null && $Object.hasOwnProperty.call(message, "rewardInfo"))
                $root.user.RewardInfo.encode(message.rewardInfo, writer.uint32(/* id 3, wireType 2 =*/26).fork(), _depth + 1).ldelim();
            if (message.rewardEntities != null && message.rewardEntities.length)
                for (let i = 0; i < message.rewardEntities.length; ++i)
                    $root.user.RewardEntity.encode(message.rewardEntities[i], writer.uint32(/* id 4, wireType 2 =*/34).fork(), _depth + 1).ldelim();
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified ExchangeRewardResponse message, length delimited. Does not implicitly {@link user.ExchangeRewardResponse.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.ExchangeRewardResponse
         * @static
         * @param {user.ExchangeRewardResponse.$Properties} message ExchangeRewardResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        ExchangeRewardResponse.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes an ExchangeRewardResponse message from the specified reader or buffer.
         * @function decode
         * @memberof user.ExchangeRewardResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.ExchangeRewardResponse & user.ExchangeRewardResponse.$Shape} ExchangeRewardResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        ExchangeRewardResponse.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.ExchangeRewardResponse();
            while (reader.pos < end) {
                let start = reader.pos;
                let tag = reader.tag();
                if (tag === _end) {
                    _end = $undefined;
                    break;
                }
                let wireType = tag & 7;
                switch (tag >>>= 3) {
                case 2: {
                        if (wireType !== 2)
                            break;
                        message.coinInfo = $root.user.CoinInfo.decode(reader, reader.size(), $undefined, _depth + 1, message.coinInfo);
                        continue;
                    }
                case 3: {
                        if (wireType !== 2)
                            break;
                        message.rewardInfo = $root.user.RewardInfo.decode(reader, reader.size(), $undefined, _depth + 1, message.rewardInfo);
                        continue;
                    }
                case 4: {
                        if (wireType !== 2)
                            break;
                        if (!(message.rewardEntities && message.rewardEntities.length))
                            message.rewardEntities = [];
                        message.rewardEntities.push($root.user.RewardEntity.decode(reader, reader.size(), $undefined, _depth + 1));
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
         * Decodes an ExchangeRewardResponse message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.ExchangeRewardResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.ExchangeRewardResponse & user.ExchangeRewardResponse.$Shape} ExchangeRewardResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        ExchangeRewardResponse.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies an ExchangeRewardResponse message.
         * @function verify
         * @memberof user.ExchangeRewardResponse
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        ExchangeRewardResponse.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.coinInfo != null && $Object.hasOwnProperty.call(message, "coinInfo")) {
                let error = $root.user.CoinInfo.verify(message.coinInfo, _depth + 1);
                if (error)
                    return "coinInfo." + error;
            }
            if (message.rewardInfo != null && $Object.hasOwnProperty.call(message, "rewardInfo")) {
                let error = $root.user.RewardInfo.verify(message.rewardInfo, _depth + 1);
                if (error)
                    return "rewardInfo." + error;
            }
            if (message.rewardEntities != null && $Object.hasOwnProperty.call(message, "rewardEntities")) {
                if (!$Array.isArray(message.rewardEntities))
                    return "rewardEntities: array expected";
                for (let i = 0; i < message.rewardEntities.length; ++i) {
                    let error = $root.user.RewardEntity.verify(message.rewardEntities[i], _depth + 1);
                    if (error)
                        return "rewardEntities." + error;
                }
            }
            return null;
        };

        /**
         * Creates an ExchangeRewardResponse message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.ExchangeRewardResponse
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.ExchangeRewardResponse} ExchangeRewardResponse
         */
        ExchangeRewardResponse.fromObject = function (object, _depth) {
            if (object instanceof $root.user.ExchangeRewardResponse)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.ExchangeRewardResponse: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.ExchangeRewardResponse();
            if (object.coinInfo != null) {
                if (!$util.isObject(object.coinInfo))
                    throw $TypeError(".user.ExchangeRewardResponse.coinInfo: object expected");
                message.coinInfo = $root.user.CoinInfo.fromObject(object.coinInfo, _depth + 1);
            }
            if (object.rewardInfo != null) {
                if (!$util.isObject(object.rewardInfo))
                    throw $TypeError(".user.ExchangeRewardResponse.rewardInfo: object expected");
                message.rewardInfo = $root.user.RewardInfo.fromObject(object.rewardInfo, _depth + 1);
            }
            if (object.rewardEntities) {
                if (!$Array.isArray(object.rewardEntities))
                    throw $TypeError(".user.ExchangeRewardResponse.rewardEntities: array expected");
                message.rewardEntities = $Array(object.rewardEntities.length);
                for (let i = 0; i < object.rewardEntities.length; ++i) {
                    if (!$util.isObject(object.rewardEntities[i]))
                        throw $TypeError(".user.ExchangeRewardResponse.rewardEntities: object expected");
                    message.rewardEntities[i] = $root.user.RewardEntity.fromObject(object.rewardEntities[i], _depth + 1);
                }
            }
            return message;
        };

        /**
         * Creates a plain object from an ExchangeRewardResponse message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.ExchangeRewardResponse
         * @static
         * @param {user.ExchangeRewardResponse} message ExchangeRewardResponse
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        ExchangeRewardResponse.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.arrays || options.defaults)
                object.rewardEntities = [];
            if (options.defaults) {
                object.coinInfo = null;
                object.rewardInfo = null;
            }
            if (message.coinInfo != null && $Object.hasOwnProperty.call(message, "coinInfo"))
                object.coinInfo = $root.user.CoinInfo.toObject(message.coinInfo, options, _depth + 1);
            if (message.rewardInfo != null && $Object.hasOwnProperty.call(message, "rewardInfo"))
                object.rewardInfo = $root.user.RewardInfo.toObject(message.rewardInfo, options, _depth + 1);
            if (message.rewardEntities && message.rewardEntities.length) {
                object.rewardEntities = $Array(message.rewardEntities.length);
                for (let j = 0; j < message.rewardEntities.length; ++j)
                    object.rewardEntities[j] = $root.user.RewardEntity.toObject(message.rewardEntities[j], options, _depth + 1);
            }
            return object;
        };

        /**
         * Converts this ExchangeRewardResponse to JSON.
         * @function toJSON
         * @memberof user.ExchangeRewardResponse
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        ExchangeRewardResponse.prototype.toJSON = function() {
            return ExchangeRewardResponse.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for ExchangeRewardResponse
         * @function getTypeUrl
         * @memberof user.ExchangeRewardResponse
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        ExchangeRewardResponse.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.ExchangeRewardResponse";
        };

        return ExchangeRewardResponse;
    })();

    user.AiChatCostRequest = (function() {

        /**
         * Properties of an AiChatCostRequest.
         * @typedef {Object} user.AiChatCostRequest.$Properties
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of an AiChatCostRequest.
         * @memberof user
         * @interface IAiChatCostRequest
         * @augments user.AiChatCostRequest.$Properties
         * @deprecated Use user.AiChatCostRequest.$Properties instead.
         */

        /**
         * Shape of an AiChatCostRequest.
         * @typedef {user.AiChatCostRequest.$Properties} user.AiChatCostRequest.$Shape
         */

        /**
         * Constructs a new AiChatCostRequest.
         * @memberof user
         * @classdesc Represents an AiChatCostRequest.
         * @constructor
         * @param {user.AiChatCostRequest.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const AiChatCostRequest = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * Creates a new AiChatCostRequest instance using the specified properties.
         * @function create
         * @memberof user.AiChatCostRequest
         * @static
         * @param {user.AiChatCostRequest.$Properties=} [properties] Properties to set
         * @returns {user.AiChatCostRequest} AiChatCostRequest instance
         * @type {{
         *   (properties: user.AiChatCostRequest.$Shape): user.AiChatCostRequest & user.AiChatCostRequest.$Shape;
         *   (properties?: user.AiChatCostRequest.$Properties): user.AiChatCostRequest;
         * }}
         */
        AiChatCostRequest.create = function(properties) {
            return new AiChatCostRequest(properties);
        };

        /**
         * Encodes the specified AiChatCostRequest message. Does not implicitly {@link user.AiChatCostRequest.verify|verify} messages.
         * @function encode
         * @memberof user.AiChatCostRequest
         * @static
         * @param {user.AiChatCostRequest.$Properties} message AiChatCostRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        AiChatCostRequest.encode = function (message, writer, _depth) {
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
         * Encodes the specified AiChatCostRequest message, length delimited. Does not implicitly {@link user.AiChatCostRequest.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.AiChatCostRequest
         * @static
         * @param {user.AiChatCostRequest.$Properties} message AiChatCostRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        AiChatCostRequest.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes an AiChatCostRequest message from the specified reader or buffer.
         * @function decode
         * @memberof user.AiChatCostRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.AiChatCostRequest & user.AiChatCostRequest.$Shape} AiChatCostRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        AiChatCostRequest.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.AiChatCostRequest();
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
         * Decodes an AiChatCostRequest message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.AiChatCostRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.AiChatCostRequest & user.AiChatCostRequest.$Shape} AiChatCostRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        AiChatCostRequest.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies an AiChatCostRequest message.
         * @function verify
         * @memberof user.AiChatCostRequest
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        AiChatCostRequest.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            return null;
        };

        /**
         * Creates an AiChatCostRequest message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.AiChatCostRequest
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.AiChatCostRequest} AiChatCostRequest
         */
        AiChatCostRequest.fromObject = function (object, _depth) {
            if (object instanceof $root.user.AiChatCostRequest)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.AiChatCostRequest: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            return new $root.user.AiChatCostRequest();
        };

        /**
         * Creates a plain object from an AiChatCostRequest message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.AiChatCostRequest
         * @static
         * @param {user.AiChatCostRequest} message AiChatCostRequest
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        AiChatCostRequest.toObject = function () {
            return {};
        };

        /**
         * Converts this AiChatCostRequest to JSON.
         * @function toJSON
         * @memberof user.AiChatCostRequest
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        AiChatCostRequest.prototype.toJSON = function() {
            return AiChatCostRequest.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for AiChatCostRequest
         * @function getTypeUrl
         * @memberof user.AiChatCostRequest
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        AiChatCostRequest.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.AiChatCostRequest";
        };

        return AiChatCostRequest;
    })();

    user.BuySceneRequest = (function() {

        /**
         * Properties of a BuySceneRequest.
         * @typedef {Object} user.BuySceneRequest.$Properties
         * @property {string|null} [sourceAddress] BuySceneRequest sourceAddress
         * @property {user.SceneAccess.Enum|null} [sceneAccess] BuySceneRequest sceneAccess
         * @property {Uint8Array|null} [sceneEncryptionData] BuySceneRequest sceneEncryptionData
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a BuySceneRequest.
         * @memberof user
         * @interface IBuySceneRequest
         * @augments user.BuySceneRequest.$Properties
         * @deprecated Use user.BuySceneRequest.$Properties instead.
         */

        /**
         * Shape of a BuySceneRequest.
         * @typedef {user.BuySceneRequest.$Properties} user.BuySceneRequest.$Shape
         */

        /**
         * Constructs a new BuySceneRequest.
         * @memberof user
         * @classdesc Represents a BuySceneRequest.
         * @constructor
         * @param {user.BuySceneRequest.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const BuySceneRequest = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * BuySceneRequest sourceAddress.
         * @member {string} sourceAddress
         * @memberof user.BuySceneRequest
         * @instance
         */
        BuySceneRequest.prototype.sourceAddress = "";

        /**
         * BuySceneRequest sceneAccess.
         * @member {user.SceneAccess.Enum} sceneAccess
         * @memberof user.BuySceneRequest
         * @instance
         */
        BuySceneRequest.prototype.sceneAccess = 0;

        /**
         * BuySceneRequest sceneEncryptionData.
         * @member {Uint8Array} sceneEncryptionData
         * @memberof user.BuySceneRequest
         * @instance
         */
        BuySceneRequest.prototype.sceneEncryptionData = $util.newBuffer([]);

        /**
         * Creates a new BuySceneRequest instance using the specified properties.
         * @function create
         * @memberof user.BuySceneRequest
         * @static
         * @param {user.BuySceneRequest.$Properties=} [properties] Properties to set
         * @returns {user.BuySceneRequest} BuySceneRequest instance
         * @type {{
         *   (properties: user.BuySceneRequest.$Shape): user.BuySceneRequest & user.BuySceneRequest.$Shape;
         *   (properties?: user.BuySceneRequest.$Properties): user.BuySceneRequest;
         * }}
         */
        BuySceneRequest.create = function(properties) {
            return new BuySceneRequest(properties);
        };

        /**
         * Encodes the specified BuySceneRequest message. Does not implicitly {@link user.BuySceneRequest.verify|verify} messages.
         * @function encode
         * @memberof user.BuySceneRequest
         * @static
         * @param {user.BuySceneRequest.$Properties} message BuySceneRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        BuySceneRequest.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.sceneEncryptionData != null && $Object.hasOwnProperty.call(message, "sceneEncryptionData") && message.sceneEncryptionData.length)
                writer.uint32(/* id 1, wireType 2 =*/10).bytes(message.sceneEncryptionData);
            if (message.sceneAccess != null && $Object.hasOwnProperty.call(message, "sceneAccess") && message.sceneAccess !== 0)
                writer.uint32(/* id 2, wireType 0 =*/16).int32(message.sceneAccess);
            if (message.sourceAddress != null && $Object.hasOwnProperty.call(message, "sourceAddress") && message.sourceAddress !== "")
                writer.uint32(/* id 5, wireType 2 =*/42).string(message.sourceAddress);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified BuySceneRequest message, length delimited. Does not implicitly {@link user.BuySceneRequest.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.BuySceneRequest
         * @static
         * @param {user.BuySceneRequest.$Properties} message BuySceneRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        BuySceneRequest.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a BuySceneRequest message from the specified reader or buffer.
         * @function decode
         * @memberof user.BuySceneRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.BuySceneRequest & user.BuySceneRequest.$Shape} BuySceneRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        BuySceneRequest.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.BuySceneRequest();
            while (reader.pos < end) {
                let start = reader.pos;
                let tag = reader.tag();
                if (tag === _end) {
                    _end = $undefined;
                    break;
                }
                let wireType = tag & 7;
                switch (tag >>>= 3) {
                case 5: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.sourceAddress = value;
                        else
                            delete message.sourceAddress;
                        continue;
                    }
                case 2: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.sceneAccess = value;
                        else
                            delete message.sceneAccess;
                        continue;
                    }
                case 1: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.bytes()).length)
                            message.sceneEncryptionData = value;
                        else
                            delete message.sceneEncryptionData;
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
         * Decodes a BuySceneRequest message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.BuySceneRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.BuySceneRequest & user.BuySceneRequest.$Shape} BuySceneRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        BuySceneRequest.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a BuySceneRequest message.
         * @function verify
         * @memberof user.BuySceneRequest
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        BuySceneRequest.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.sourceAddress != null && $Object.hasOwnProperty.call(message, "sourceAddress"))
                if (!$util.isString(message.sourceAddress))
                    return "sourceAddress: string expected";
            if (message.sceneAccess != null && $Object.hasOwnProperty.call(message, "sceneAccess"))
                if (typeof message.sceneAccess !== "number" || (message.sceneAccess | 0) !== message.sceneAccess)
                    return "sceneAccess: enum value expected";
            if (message.sceneEncryptionData != null && $Object.hasOwnProperty.call(message, "sceneEncryptionData"))
                if (!(message.sceneEncryptionData && typeof message.sceneEncryptionData.length === "number" || $util.isString(message.sceneEncryptionData)))
                    return "sceneEncryptionData: buffer expected";
            return null;
        };

        /**
         * Creates a BuySceneRequest message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.BuySceneRequest
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.BuySceneRequest} BuySceneRequest
         */
        BuySceneRequest.fromObject = function (object, _depth) {
            if (object instanceof $root.user.BuySceneRequest)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.BuySceneRequest: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.BuySceneRequest();
            if (object.sourceAddress != null)
                if (typeof object.sourceAddress !== "string" || object.sourceAddress.length)
                    message.sourceAddress = $String(object.sourceAddress);
            if (object.sceneAccess !== 0 && (typeof object.sceneAccess !== "string" || $root.user.SceneAccess.Enum[object.sceneAccess] !== 0))
                switch (object.sceneAccess) {
                case "NONE":
                case 0:
                    message.sceneAccess = 0;
                    break;
                case "BROWSE":
                case 2:
                    message.sceneAccess = 2;
                    break;
                default:
                    if (typeof object.sceneAccess === "number" && (object.sceneAccess | 0) === object.sceneAccess)
                        message.sceneAccess = object.sceneAccess;
                }
            if (object.sceneEncryptionData != null)
                if (object.sceneEncryptionData.length)
                    if (typeof object.sceneEncryptionData === "string")
                        $util.base64.decode(object.sceneEncryptionData, message.sceneEncryptionData = $util.newBuffer($util.base64.length(object.sceneEncryptionData)), 0);
                    else if (object.sceneEncryptionData.length >= 0)
                        message.sceneEncryptionData = object.sceneEncryptionData;
            return message;
        };

        /**
         * Creates a plain object from a BuySceneRequest message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.BuySceneRequest
         * @static
         * @param {user.BuySceneRequest} message BuySceneRequest
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        BuySceneRequest.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                if (options.bytes === $String)
                    object.sceneEncryptionData = "";
                else {
                    object.sceneEncryptionData = [];
                    if (options.bytes !== $Array)
                        object.sceneEncryptionData = $util.newBuffer(object.sceneEncryptionData);
                }
                object.sceneAccess = options.enums === $String ? "NONE" : 0;
                object.sourceAddress = "";
            }
            if (message.sceneEncryptionData != null && $Object.hasOwnProperty.call(message, "sceneEncryptionData"))
                object.sceneEncryptionData = options.bytes === $String ? $util.base64.encode(message.sceneEncryptionData, 0, message.sceneEncryptionData.length) : options.bytes === $Array ? $Array.prototype.slice.call(message.sceneEncryptionData) : message.sceneEncryptionData;
            if (message.sceneAccess != null && $Object.hasOwnProperty.call(message, "sceneAccess"))
                object.sceneAccess = options.enums === $String ? $root.user.SceneAccess.Enum[message.sceneAccess] === $undefined ? message.sceneAccess : $root.user.SceneAccess.Enum[message.sceneAccess] : message.sceneAccess;
            if (message.sourceAddress != null && $Object.hasOwnProperty.call(message, "sourceAddress"))
                object.sourceAddress = message.sourceAddress;
            return object;
        };

        /**
         * Converts this BuySceneRequest to JSON.
         * @function toJSON
         * @memberof user.BuySceneRequest
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        BuySceneRequest.prototype.toJSON = function() {
            return BuySceneRequest.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for BuySceneRequest
         * @function getTypeUrl
         * @memberof user.BuySceneRequest
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        BuySceneRequest.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.BuySceneRequest";
        };

        return BuySceneRequest;
    })();

    user.BuyAttachmentRequest = (function() {

        /**
         * Properties of a BuyAttachmentRequest.
         * @typedef {Object} user.BuyAttachmentRequest.$Properties
         * @property {string|null} [sourceAddress] BuyAttachmentRequest sourceAddress
         * @property {boolean|null} [useVoucher] BuyAttachmentRequest useVoucher
         * @property {Uint8Array|null} [attachmentEncryptionData] BuyAttachmentRequest attachmentEncryptionData
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a BuyAttachmentRequest.
         * @memberof user
         * @interface IBuyAttachmentRequest
         * @augments user.BuyAttachmentRequest.$Properties
         * @deprecated Use user.BuyAttachmentRequest.$Properties instead.
         */

        /**
         * Shape of a BuyAttachmentRequest.
         * @typedef {user.BuyAttachmentRequest.$Properties} user.BuyAttachmentRequest.$Shape
         */

        /**
         * Constructs a new BuyAttachmentRequest.
         * @memberof user
         * @classdesc Represents a BuyAttachmentRequest.
         * @constructor
         * @param {user.BuyAttachmentRequest.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const BuyAttachmentRequest = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * BuyAttachmentRequest sourceAddress.
         * @member {string} sourceAddress
         * @memberof user.BuyAttachmentRequest
         * @instance
         */
        BuyAttachmentRequest.prototype.sourceAddress = "";

        /**
         * BuyAttachmentRequest useVoucher.
         * @member {boolean} useVoucher
         * @memberof user.BuyAttachmentRequest
         * @instance
         */
        BuyAttachmentRequest.prototype.useVoucher = false;

        /**
         * BuyAttachmentRequest attachmentEncryptionData.
         * @member {Uint8Array} attachmentEncryptionData
         * @memberof user.BuyAttachmentRequest
         * @instance
         */
        BuyAttachmentRequest.prototype.attachmentEncryptionData = $util.newBuffer([]);

        /**
         * Creates a new BuyAttachmentRequest instance using the specified properties.
         * @function create
         * @memberof user.BuyAttachmentRequest
         * @static
         * @param {user.BuyAttachmentRequest.$Properties=} [properties] Properties to set
         * @returns {user.BuyAttachmentRequest} BuyAttachmentRequest instance
         * @type {{
         *   (properties: user.BuyAttachmentRequest.$Shape): user.BuyAttachmentRequest & user.BuyAttachmentRequest.$Shape;
         *   (properties?: user.BuyAttachmentRequest.$Properties): user.BuyAttachmentRequest;
         * }}
         */
        BuyAttachmentRequest.create = function(properties) {
            return new BuyAttachmentRequest(properties);
        };

        /**
         * Encodes the specified BuyAttachmentRequest message. Does not implicitly {@link user.BuyAttachmentRequest.verify|verify} messages.
         * @function encode
         * @memberof user.BuyAttachmentRequest
         * @static
         * @param {user.BuyAttachmentRequest.$Properties} message BuyAttachmentRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        BuyAttachmentRequest.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.attachmentEncryptionData != null && $Object.hasOwnProperty.call(message, "attachmentEncryptionData") && message.attachmentEncryptionData.length)
                writer.uint32(/* id 1, wireType 2 =*/10).bytes(message.attachmentEncryptionData);
            if (message.useVoucher != null && $Object.hasOwnProperty.call(message, "useVoucher") && message.useVoucher !== false)
                writer.uint32(/* id 2, wireType 0 =*/16).bool(message.useVoucher);
            if (message.sourceAddress != null && $Object.hasOwnProperty.call(message, "sourceAddress") && message.sourceAddress !== "")
                writer.uint32(/* id 3, wireType 2 =*/26).string(message.sourceAddress);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified BuyAttachmentRequest message, length delimited. Does not implicitly {@link user.BuyAttachmentRequest.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.BuyAttachmentRequest
         * @static
         * @param {user.BuyAttachmentRequest.$Properties} message BuyAttachmentRequest message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        BuyAttachmentRequest.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a BuyAttachmentRequest message from the specified reader or buffer.
         * @function decode
         * @memberof user.BuyAttachmentRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.BuyAttachmentRequest & user.BuyAttachmentRequest.$Shape} BuyAttachmentRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        BuyAttachmentRequest.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.BuyAttachmentRequest();
            while (reader.pos < end) {
                let start = reader.pos;
                let tag = reader.tag();
                if (tag === _end) {
                    _end = $undefined;
                    break;
                }
                let wireType = tag & 7;
                switch (tag >>>= 3) {
                case 3: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.sourceAddress = value;
                        else
                            delete message.sourceAddress;
                        continue;
                    }
                case 2: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.bool())
                            message.useVoucher = value;
                        else
                            delete message.useVoucher;
                        continue;
                    }
                case 1: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.bytes()).length)
                            message.attachmentEncryptionData = value;
                        else
                            delete message.attachmentEncryptionData;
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
         * Decodes a BuyAttachmentRequest message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.BuyAttachmentRequest
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.BuyAttachmentRequest & user.BuyAttachmentRequest.$Shape} BuyAttachmentRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        BuyAttachmentRequest.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a BuyAttachmentRequest message.
         * @function verify
         * @memberof user.BuyAttachmentRequest
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        BuyAttachmentRequest.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.sourceAddress != null && $Object.hasOwnProperty.call(message, "sourceAddress"))
                if (!$util.isString(message.sourceAddress))
                    return "sourceAddress: string expected";
            if (message.useVoucher != null && $Object.hasOwnProperty.call(message, "useVoucher"))
                if (typeof message.useVoucher !== "boolean")
                    return "useVoucher: boolean expected";
            if (message.attachmentEncryptionData != null && $Object.hasOwnProperty.call(message, "attachmentEncryptionData"))
                if (!(message.attachmentEncryptionData && typeof message.attachmentEncryptionData.length === "number" || $util.isString(message.attachmentEncryptionData)))
                    return "attachmentEncryptionData: buffer expected";
            return null;
        };

        /**
         * Creates a BuyAttachmentRequest message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.BuyAttachmentRequest
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.BuyAttachmentRequest} BuyAttachmentRequest
         */
        BuyAttachmentRequest.fromObject = function (object, _depth) {
            if (object instanceof $root.user.BuyAttachmentRequest)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.BuyAttachmentRequest: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.BuyAttachmentRequest();
            if (object.sourceAddress != null)
                if (typeof object.sourceAddress !== "string" || object.sourceAddress.length)
                    message.sourceAddress = $String(object.sourceAddress);
            if (object.useVoucher != null)
                if (object.useVoucher)
                    message.useVoucher = $Boolean(object.useVoucher);
            if (object.attachmentEncryptionData != null)
                if (object.attachmentEncryptionData.length)
                    if (typeof object.attachmentEncryptionData === "string")
                        $util.base64.decode(object.attachmentEncryptionData, message.attachmentEncryptionData = $util.newBuffer($util.base64.length(object.attachmentEncryptionData)), 0);
                    else if (object.attachmentEncryptionData.length >= 0)
                        message.attachmentEncryptionData = object.attachmentEncryptionData;
            return message;
        };

        /**
         * Creates a plain object from a BuyAttachmentRequest message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.BuyAttachmentRequest
         * @static
         * @param {user.BuyAttachmentRequest} message BuyAttachmentRequest
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        BuyAttachmentRequest.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                if (options.bytes === $String)
                    object.attachmentEncryptionData = "";
                else {
                    object.attachmentEncryptionData = [];
                    if (options.bytes !== $Array)
                        object.attachmentEncryptionData = $util.newBuffer(object.attachmentEncryptionData);
                }
                object.useVoucher = false;
                object.sourceAddress = "";
            }
            if (message.attachmentEncryptionData != null && $Object.hasOwnProperty.call(message, "attachmentEncryptionData"))
                object.attachmentEncryptionData = options.bytes === $String ? $util.base64.encode(message.attachmentEncryptionData, 0, message.attachmentEncryptionData.length) : options.bytes === $Array ? $Array.prototype.slice.call(message.attachmentEncryptionData) : message.attachmentEncryptionData;
            if (message.useVoucher != null && $Object.hasOwnProperty.call(message, "useVoucher"))
                object.useVoucher = message.useVoucher;
            if (message.sourceAddress != null && $Object.hasOwnProperty.call(message, "sourceAddress"))
                object.sourceAddress = message.sourceAddress;
            return object;
        };

        /**
         * Converts this BuyAttachmentRequest to JSON.
         * @function toJSON
         * @memberof user.BuyAttachmentRequest
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        BuyAttachmentRequest.prototype.toJSON = function() {
            return BuyAttachmentRequest.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for BuyAttachmentRequest
         * @function getTypeUrl
         * @memberof user.BuyAttachmentRequest
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        BuyAttachmentRequest.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.BuyAttachmentRequest";
        };

        return BuyAttachmentRequest;
    })();

    user.BuyResourceResponse = (function() {

        /**
         * Properties of a BuyResourceResponse.
         * @typedef {Object} user.BuyResourceResponse.$Properties
         * @property {user.CoinInfo.$Properties|null} [coinInfo] BuyResourceResponse coinInfo
         * @property {number|null} [costCoin] BuyResourceResponse costCoin
         * @property {number|null} [costVoucher] BuyResourceResponse costVoucher
         * @property {string|null} [encryptionKey] BuyResourceResponse encryptionKey
         * @property {boolean|null} [errorNotEnoughCoin] BuyResourceResponse errorNotEnoughCoin
         * @property {boolean|null} [errorNotEnoughVoucher] BuyResourceResponse errorNotEnoughVoucher
         * @property {boolean|null} [errorDailyLimitReached] BuyResourceResponse errorDailyLimitReached
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a BuyResourceResponse.
         * @memberof user
         * @interface IBuyResourceResponse
         * @augments user.BuyResourceResponse.$Properties
         * @deprecated Use user.BuyResourceResponse.$Properties instead.
         */

        /**
         * Shape of a BuyResourceResponse.
         * @typedef {user.BuyResourceResponse.$Properties} user.BuyResourceResponse.$Shape
         */

        /**
         * Constructs a new BuyResourceResponse.
         * @memberof user
         * @classdesc Represents a BuyResourceResponse.
         * @constructor
         * @param {user.BuyResourceResponse.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const BuyResourceResponse = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * BuyResourceResponse coinInfo.
         * @member {user.CoinInfo.$Properties|null|undefined} coinInfo
         * @memberof user.BuyResourceResponse
         * @instance
         */
        BuyResourceResponse.prototype.coinInfo = null;

        /**
         * BuyResourceResponse costCoin.
         * @member {number} costCoin
         * @memberof user.BuyResourceResponse
         * @instance
         */
        BuyResourceResponse.prototype.costCoin = 0;

        /**
         * BuyResourceResponse costVoucher.
         * @member {number} costVoucher
         * @memberof user.BuyResourceResponse
         * @instance
         */
        BuyResourceResponse.prototype.costVoucher = 0;

        /**
         * BuyResourceResponse encryptionKey.
         * @member {string} encryptionKey
         * @memberof user.BuyResourceResponse
         * @instance
         */
        BuyResourceResponse.prototype.encryptionKey = "";

        /**
         * BuyResourceResponse errorNotEnoughCoin.
         * @member {boolean} errorNotEnoughCoin
         * @memberof user.BuyResourceResponse
         * @instance
         */
        BuyResourceResponse.prototype.errorNotEnoughCoin = false;

        /**
         * BuyResourceResponse errorNotEnoughVoucher.
         * @member {boolean} errorNotEnoughVoucher
         * @memberof user.BuyResourceResponse
         * @instance
         */
        BuyResourceResponse.prototype.errorNotEnoughVoucher = false;

        /**
         * BuyResourceResponse errorDailyLimitReached.
         * @member {boolean} errorDailyLimitReached
         * @memberof user.BuyResourceResponse
         * @instance
         */
        BuyResourceResponse.prototype.errorDailyLimitReached = false;

        /**
         * Creates a new BuyResourceResponse instance using the specified properties.
         * @function create
         * @memberof user.BuyResourceResponse
         * @static
         * @param {user.BuyResourceResponse.$Properties=} [properties] Properties to set
         * @returns {user.BuyResourceResponse} BuyResourceResponse instance
         * @type {{
         *   (properties: user.BuyResourceResponse.$Shape): user.BuyResourceResponse & user.BuyResourceResponse.$Shape;
         *   (properties?: user.BuyResourceResponse.$Properties): user.BuyResourceResponse;
         * }}
         */
        BuyResourceResponse.create = function(properties) {
            return new BuyResourceResponse(properties);
        };

        /**
         * Encodes the specified BuyResourceResponse message. Does not implicitly {@link user.BuyResourceResponse.verify|verify} messages.
         * @function encode
         * @memberof user.BuyResourceResponse
         * @static
         * @param {user.BuyResourceResponse.$Properties} message BuyResourceResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        BuyResourceResponse.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.coinInfo != null && $Object.hasOwnProperty.call(message, "coinInfo"))
                $root.user.CoinInfo.encode(message.coinInfo, writer.uint32(/* id 1, wireType 2 =*/10).fork(), _depth + 1).ldelim();
            if (message.costCoin != null && $Object.hasOwnProperty.call(message, "costCoin") && !$Object.is(message.costCoin, 0))
                writer.uint32(/* id 2, wireType 1 =*/17).double(message.costCoin);
            if (message.costVoucher != null && $Object.hasOwnProperty.call(message, "costVoucher") && message.costVoucher !== 0)
                writer.uint32(/* id 3, wireType 0 =*/24).int32(message.costVoucher);
            if (message.encryptionKey != null && $Object.hasOwnProperty.call(message, "encryptionKey") && message.encryptionKey !== "")
                writer.uint32(/* id 10, wireType 2 =*/82).string(message.encryptionKey);
            if (message.errorNotEnoughCoin != null && $Object.hasOwnProperty.call(message, "errorNotEnoughCoin") && message.errorNotEnoughCoin !== false)
                writer.uint32(/* id 100, wireType 0 =*/800).bool(message.errorNotEnoughCoin);
            if (message.errorNotEnoughVoucher != null && $Object.hasOwnProperty.call(message, "errorNotEnoughVoucher") && message.errorNotEnoughVoucher !== false)
                writer.uint32(/* id 101, wireType 0 =*/808).bool(message.errorNotEnoughVoucher);
            if (message.errorDailyLimitReached != null && $Object.hasOwnProperty.call(message, "errorDailyLimitReached") && message.errorDailyLimitReached !== false)
                writer.uint32(/* id 102, wireType 0 =*/816).bool(message.errorDailyLimitReached);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified BuyResourceResponse message, length delimited. Does not implicitly {@link user.BuyResourceResponse.verify|verify} messages.
         * @function encodeDelimited
         * @memberof user.BuyResourceResponse
         * @static
         * @param {user.BuyResourceResponse.$Properties} message BuyResourceResponse message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        BuyResourceResponse.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a BuyResourceResponse message from the specified reader or buffer.
         * @function decode
         * @memberof user.BuyResourceResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {user.BuyResourceResponse & user.BuyResourceResponse.$Shape} BuyResourceResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        BuyResourceResponse.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.user.BuyResourceResponse();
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
                        message.coinInfo = $root.user.CoinInfo.decode(reader, reader.size(), $undefined, _depth + 1, message.coinInfo);
                        continue;
                    }
                case 2: {
                        if (wireType !== 1)
                            break;
                        if (!$Object.is(value = reader.double(), 0))
                            message.costCoin = value;
                        else
                            delete message.costCoin;
                        continue;
                    }
                case 3: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.costVoucher = value;
                        else
                            delete message.costVoucher;
                        continue;
                    }
                case 10: {
                        if (wireType !== 2)
                            break;
                        if ((value = reader.stringVerify()).length)
                            message.encryptionKey = value;
                        else
                            delete message.encryptionKey;
                        continue;
                    }
                case 100: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.bool())
                            message.errorNotEnoughCoin = value;
                        else
                            delete message.errorNotEnoughCoin;
                        continue;
                    }
                case 101: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.bool())
                            message.errorNotEnoughVoucher = value;
                        else
                            delete message.errorNotEnoughVoucher;
                        continue;
                    }
                case 102: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.bool())
                            message.errorDailyLimitReached = value;
                        else
                            delete message.errorDailyLimitReached;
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
         * Decodes a BuyResourceResponse message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof user.BuyResourceResponse
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {user.BuyResourceResponse & user.BuyResourceResponse.$Shape} BuyResourceResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        BuyResourceResponse.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a BuyResourceResponse message.
         * @function verify
         * @memberof user.BuyResourceResponse
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        BuyResourceResponse.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.coinInfo != null && $Object.hasOwnProperty.call(message, "coinInfo")) {
                let error = $root.user.CoinInfo.verify(message.coinInfo, _depth + 1);
                if (error)
                    return "coinInfo." + error;
            }
            if (message.costCoin != null && $Object.hasOwnProperty.call(message, "costCoin"))
                if (typeof message.costCoin !== "number")
                    return "costCoin: number expected";
            if (message.costVoucher != null && $Object.hasOwnProperty.call(message, "costVoucher"))
                if (!$util.isInteger(message.costVoucher))
                    return "costVoucher: integer expected";
            if (message.encryptionKey != null && $Object.hasOwnProperty.call(message, "encryptionKey"))
                if (!$util.isString(message.encryptionKey))
                    return "encryptionKey: string expected";
            if (message.errorNotEnoughCoin != null && $Object.hasOwnProperty.call(message, "errorNotEnoughCoin"))
                if (typeof message.errorNotEnoughCoin !== "boolean")
                    return "errorNotEnoughCoin: boolean expected";
            if (message.errorNotEnoughVoucher != null && $Object.hasOwnProperty.call(message, "errorNotEnoughVoucher"))
                if (typeof message.errorNotEnoughVoucher !== "boolean")
                    return "errorNotEnoughVoucher: boolean expected";
            if (message.errorDailyLimitReached != null && $Object.hasOwnProperty.call(message, "errorDailyLimitReached"))
                if (typeof message.errorDailyLimitReached !== "boolean")
                    return "errorDailyLimitReached: boolean expected";
            return null;
        };

        /**
         * Creates a BuyResourceResponse message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof user.BuyResourceResponse
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {user.BuyResourceResponse} BuyResourceResponse
         */
        BuyResourceResponse.fromObject = function (object, _depth) {
            if (object instanceof $root.user.BuyResourceResponse)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".user.BuyResourceResponse: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.user.BuyResourceResponse();
            if (object.coinInfo != null) {
                if (!$util.isObject(object.coinInfo))
                    throw $TypeError(".user.BuyResourceResponse.coinInfo: object expected");
                message.coinInfo = $root.user.CoinInfo.fromObject(object.coinInfo, _depth + 1);
            }
            if (object.costCoin != null)
                if (!$Object.is($Number(object.costCoin), 0))
                    message.costCoin = $Number(object.costCoin);
            if (object.costVoucher != null)
                if ($Number(object.costVoucher) !== 0)
                    message.costVoucher = object.costVoucher | 0;
            if (object.encryptionKey != null)
                if (typeof object.encryptionKey !== "string" || object.encryptionKey.length)
                    message.encryptionKey = $String(object.encryptionKey);
            if (object.errorNotEnoughCoin != null)
                if (object.errorNotEnoughCoin)
                    message.errorNotEnoughCoin = $Boolean(object.errorNotEnoughCoin);
            if (object.errorNotEnoughVoucher != null)
                if (object.errorNotEnoughVoucher)
                    message.errorNotEnoughVoucher = $Boolean(object.errorNotEnoughVoucher);
            if (object.errorDailyLimitReached != null)
                if (object.errorDailyLimitReached)
                    message.errorDailyLimitReached = $Boolean(object.errorDailyLimitReached);
            return message;
        };

        /**
         * Creates a plain object from a BuyResourceResponse message. Also converts values to other types if specified.
         * @function toObject
         * @memberof user.BuyResourceResponse
         * @static
         * @param {user.BuyResourceResponse} message BuyResourceResponse
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        BuyResourceResponse.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.coinInfo = null;
                object.costCoin = 0;
                object.costVoucher = 0;
                object.encryptionKey = "";
                object.errorNotEnoughCoin = false;
                object.errorNotEnoughVoucher = false;
                object.errorDailyLimitReached = false;
            }
            if (message.coinInfo != null && $Object.hasOwnProperty.call(message, "coinInfo"))
                object.coinInfo = $root.user.CoinInfo.toObject(message.coinInfo, options, _depth + 1);
            if (message.costCoin != null && $Object.hasOwnProperty.call(message, "costCoin"))
                object.costCoin = options.json && !$isFinite(message.costCoin) ? $String(message.costCoin) : message.costCoin;
            if (message.costVoucher != null && $Object.hasOwnProperty.call(message, "costVoucher"))
                object.costVoucher = message.costVoucher;
            if (message.encryptionKey != null && $Object.hasOwnProperty.call(message, "encryptionKey"))
                object.encryptionKey = message.encryptionKey;
            if (message.errorNotEnoughCoin != null && $Object.hasOwnProperty.call(message, "errorNotEnoughCoin"))
                object.errorNotEnoughCoin = message.errorNotEnoughCoin;
            if (message.errorNotEnoughVoucher != null && $Object.hasOwnProperty.call(message, "errorNotEnoughVoucher"))
                object.errorNotEnoughVoucher = message.errorNotEnoughVoucher;
            if (message.errorDailyLimitReached != null && $Object.hasOwnProperty.call(message, "errorDailyLimitReached"))
                object.errorDailyLimitReached = message.errorDailyLimitReached;
            return object;
        };

        /**
         * Converts this BuyResourceResponse to JSON.
         * @function toJSON
         * @memberof user.BuyResourceResponse
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        BuyResourceResponse.prototype.toJSON = function() {
            return BuyResourceResponse.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for BuyResourceResponse
         * @function getTypeUrl
         * @memberof user.BuyResourceResponse
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        BuyResourceResponse.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/user.BuyResourceResponse";
        };

        return BuyResourceResponse;
    })();

    user.SceneAccess = (function() {

        /**
         * Namespace SceneAccess.
         * @memberof user
         * @namespace
         */
        const SceneAccess = {};

        /**
         * Enum enum.
         * @name user.SceneAccess.Enum
         * @enum {number}
         * @property {number} NONE=0 NONE value
         * @property {number} BROWSE=2 BROWSE value
         */
        SceneAccess.Enum = (function() {
            const valuesById = $Object.create(null), values = $Object.create(valuesById);
            values[valuesById[0] = "NONE"] = 0;
            values[valuesById[2] = "BROWSE"] = 2;
            return values;
        })();

        return SceneAccess;
    })();

    return user;
})();

export const p2p = $root.p2p = (() => {

    /**
     * Namespace p2p.
     * @exports p2p
     * @namespace
     */
    const p2p = {};

    p2p.Operation = (function() {

        /**
         * Properties of an Operation.
         * @typedef {Object} p2p.Operation.$Properties
         * @property {p2p.UserServerConfig.$Properties|null} [userServer] Operation userServer
         * @property {p2p.SourceConfig.$Properties|null} [source] Operation source
         * @property {p2p.AiServerConfig.$Properties|null} [aiServer] Operation aiServer
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of an Operation.
         * @memberof p2p
         * @interface IOperation
         * @augments p2p.Operation.$Properties
         * @deprecated Use p2p.Operation.$Properties instead.
         */

        /**
         * Shape of an Operation.
         * @typedef {{
         *   userServer?: p2p.UserServerConfig.$Shape|null;
         *   source?: p2p.SourceConfig.$Shape|null;
         *   aiServer?: p2p.AiServerConfig.$Shape|null;
         *   $unknowns?: Array.<Uint8Array>;
         * }} p2p.Operation.$Shape
         */

        /**
         * Constructs a new Operation.
         * @memberof p2p
         * @classdesc Represents an Operation.
         * @constructor
         * @param {p2p.Operation.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const Operation = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * Operation userServer.
         * @member {p2p.UserServerConfig.$Properties|null|undefined} userServer
         * @memberof p2p.Operation
         * @instance
         */
        Operation.prototype.userServer = null;

        /**
         * Operation source.
         * @member {p2p.SourceConfig.$Properties|null|undefined} source
         * @memberof p2p.Operation
         * @instance
         */
        Operation.prototype.source = null;

        /**
         * Operation aiServer.
         * @member {p2p.AiServerConfig.$Properties|null|undefined} aiServer
         * @memberof p2p.Operation
         * @instance
         */
        Operation.prototype.aiServer = null;

        /**
         * Creates a new Operation instance using the specified properties.
         * @function create
         * @memberof p2p.Operation
         * @static
         * @param {p2p.Operation.$Properties=} [properties] Properties to set
         * @returns {p2p.Operation} Operation instance
         * @type {{
         *   (properties: p2p.Operation.$Shape): p2p.Operation & p2p.Operation.$Shape;
         *   (properties?: p2p.Operation.$Properties): p2p.Operation;
         * }}
         */
        Operation.create = function(properties) {
            return new Operation(properties);
        };

        /**
         * Encodes the specified Operation message. Does not implicitly {@link p2p.Operation.verify|verify} messages.
         * @function encode
         * @memberof p2p.Operation
         * @static
         * @param {p2p.Operation.$Properties} message Operation message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Operation.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.userServer != null && $Object.hasOwnProperty.call(message, "userServer"))
                $root.p2p.UserServerConfig.encode(message.userServer, writer.uint32(/* id 1, wireType 2 =*/10).fork(), _depth + 1).ldelim();
            if (message.aiServer != null && $Object.hasOwnProperty.call(message, "aiServer"))
                $root.p2p.AiServerConfig.encode(message.aiServer, writer.uint32(/* id 4, wireType 2 =*/34).fork(), _depth + 1).ldelim();
            if (message.source != null && $Object.hasOwnProperty.call(message, "source"))
                $root.p2p.SourceConfig.encode(message.source, writer.uint32(/* id 5, wireType 2 =*/42).fork(), _depth + 1).ldelim();
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified Operation message, length delimited. Does not implicitly {@link p2p.Operation.verify|verify} messages.
         * @function encodeDelimited
         * @memberof p2p.Operation
         * @static
         * @param {p2p.Operation.$Properties} message Operation message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Operation.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes an Operation message from the specified reader or buffer.
         * @function decode
         * @memberof p2p.Operation
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {p2p.Operation & p2p.Operation.$Shape} Operation
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Operation.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.p2p.Operation();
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
                        message.userServer = $root.p2p.UserServerConfig.decode(reader, reader.size(), $undefined, _depth + 1, message.userServer);
                        continue;
                    }
                case 5: {
                        if (wireType !== 2)
                            break;
                        message.source = $root.p2p.SourceConfig.decode(reader, reader.size(), $undefined, _depth + 1, message.source);
                        continue;
                    }
                case 4: {
                        if (wireType !== 2)
                            break;
                        message.aiServer = $root.p2p.AiServerConfig.decode(reader, reader.size(), $undefined, _depth + 1, message.aiServer);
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
         * Decodes an Operation message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof p2p.Operation
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {p2p.Operation & p2p.Operation.$Shape} Operation
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Operation.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies an Operation message.
         * @function verify
         * @memberof p2p.Operation
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Operation.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.userServer != null && $Object.hasOwnProperty.call(message, "userServer")) {
                let error = $root.p2p.UserServerConfig.verify(message.userServer, _depth + 1);
                if (error)
                    return "userServer." + error;
            }
            if (message.source != null && $Object.hasOwnProperty.call(message, "source")) {
                let error = $root.p2p.SourceConfig.verify(message.source, _depth + 1);
                if (error)
                    return "source." + error;
            }
            if (message.aiServer != null && $Object.hasOwnProperty.call(message, "aiServer")) {
                let error = $root.p2p.AiServerConfig.verify(message.aiServer, _depth + 1);
                if (error)
                    return "aiServer." + error;
            }
            return null;
        };

        /**
         * Creates an Operation message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof p2p.Operation
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {p2p.Operation} Operation
         */
        Operation.fromObject = function (object, _depth) {
            if (object instanceof $root.p2p.Operation)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".p2p.Operation: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.p2p.Operation();
            if (object.userServer != null) {
                if (!$util.isObject(object.userServer))
                    throw $TypeError(".p2p.Operation.userServer: object expected");
                message.userServer = $root.p2p.UserServerConfig.fromObject(object.userServer, _depth + 1);
            }
            if (object.source != null) {
                if (!$util.isObject(object.source))
                    throw $TypeError(".p2p.Operation.source: object expected");
                message.source = $root.p2p.SourceConfig.fromObject(object.source, _depth + 1);
            }
            if (object.aiServer != null) {
                if (!$util.isObject(object.aiServer))
                    throw $TypeError(".p2p.Operation.aiServer: object expected");
                message.aiServer = $root.p2p.AiServerConfig.fromObject(object.aiServer, _depth + 1);
            }
            return message;
        };

        /**
         * Creates a plain object from an Operation message. Also converts values to other types if specified.
         * @function toObject
         * @memberof p2p.Operation
         * @static
         * @param {p2p.Operation} message Operation
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Operation.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.userServer = null;
                object.aiServer = null;
                object.source = null;
            }
            if (message.userServer != null && $Object.hasOwnProperty.call(message, "userServer"))
                object.userServer = $root.p2p.UserServerConfig.toObject(message.userServer, options, _depth + 1);
            if (message.aiServer != null && $Object.hasOwnProperty.call(message, "aiServer"))
                object.aiServer = $root.p2p.AiServerConfig.toObject(message.aiServer, options, _depth + 1);
            if (message.source != null && $Object.hasOwnProperty.call(message, "source"))
                object.source = $root.p2p.SourceConfig.toObject(message.source, options, _depth + 1);
            return object;
        };

        /**
         * Converts this Operation to JSON.
         * @function toJSON
         * @memberof p2p.Operation
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Operation.prototype.toJSON = function() {
            return Operation.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for Operation
         * @function getTypeUrl
         * @memberof p2p.Operation
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        Operation.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/p2p.Operation";
        };

        return Operation;
    })();

    p2p.AiServerConfig = (function() {

        /**
         * Properties of an AiServerConfig.
         * @typedef {Object} p2p.AiServerConfig.$Properties
         * @property {p2p.AiAgentConfig.$Properties|null} [agent] AiServerConfig agent
         * @property {number|null} [perChatCoinCost] AiServerConfig perChatCoinCost
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of an AiServerConfig.
         * @memberof p2p
         * @interface IAiServerConfig
         * @augments p2p.AiServerConfig.$Properties
         * @deprecated Use p2p.AiServerConfig.$Properties instead.
         */

        /**
         * Shape of an AiServerConfig.
         * @typedef {p2p.AiServerConfig.$Properties} p2p.AiServerConfig.$Shape
         */

        /**
         * Constructs a new AiServerConfig.
         * @memberof p2p
         * @classdesc Represents an AiServerConfig.
         * @constructor
         * @param {p2p.AiServerConfig.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const AiServerConfig = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * AiServerConfig agent.
         * @member {p2p.AiAgentConfig.$Properties|null|undefined} agent
         * @memberof p2p.AiServerConfig
         * @instance
         */
        AiServerConfig.prototype.agent = null;

        /**
         * AiServerConfig perChatCoinCost.
         * @member {number} perChatCoinCost
         * @memberof p2p.AiServerConfig
         * @instance
         */
        AiServerConfig.prototype.perChatCoinCost = 0;

        /**
         * Creates a new AiServerConfig instance using the specified properties.
         * @function create
         * @memberof p2p.AiServerConfig
         * @static
         * @param {p2p.AiServerConfig.$Properties=} [properties] Properties to set
         * @returns {p2p.AiServerConfig} AiServerConfig instance
         * @type {{
         *   (properties: p2p.AiServerConfig.$Shape): p2p.AiServerConfig & p2p.AiServerConfig.$Shape;
         *   (properties?: p2p.AiServerConfig.$Properties): p2p.AiServerConfig;
         * }}
         */
        AiServerConfig.create = function(properties) {
            return new AiServerConfig(properties);
        };

        /**
         * Encodes the specified AiServerConfig message. Does not implicitly {@link p2p.AiServerConfig.verify|verify} messages.
         * @function encode
         * @memberof p2p.AiServerConfig
         * @static
         * @param {p2p.AiServerConfig.$Properties} message AiServerConfig message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        AiServerConfig.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.agent != null && $Object.hasOwnProperty.call(message, "agent"))
                $root.p2p.AiAgentConfig.encode(message.agent, writer.uint32(/* id 1, wireType 2 =*/10).fork(), _depth + 1).ldelim();
            if (message.perChatCoinCost != null && $Object.hasOwnProperty.call(message, "perChatCoinCost") && !$Object.is(message.perChatCoinCost, 0))
                writer.uint32(/* id 2, wireType 5 =*/21).float(message.perChatCoinCost);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified AiServerConfig message, length delimited. Does not implicitly {@link p2p.AiServerConfig.verify|verify} messages.
         * @function encodeDelimited
         * @memberof p2p.AiServerConfig
         * @static
         * @param {p2p.AiServerConfig.$Properties} message AiServerConfig message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        AiServerConfig.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes an AiServerConfig message from the specified reader or buffer.
         * @function decode
         * @memberof p2p.AiServerConfig
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {p2p.AiServerConfig & p2p.AiServerConfig.$Shape} AiServerConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        AiServerConfig.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.p2p.AiServerConfig();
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
                        message.agent = $root.p2p.AiAgentConfig.decode(reader, reader.size(), $undefined, _depth + 1, message.agent);
                        continue;
                    }
                case 2: {
                        if (wireType !== 5)
                            break;
                        if (!$Object.is(value = reader.float(), 0))
                            message.perChatCoinCost = value;
                        else
                            delete message.perChatCoinCost;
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
         * Decodes an AiServerConfig message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof p2p.AiServerConfig
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {p2p.AiServerConfig & p2p.AiServerConfig.$Shape} AiServerConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        AiServerConfig.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies an AiServerConfig message.
         * @function verify
         * @memberof p2p.AiServerConfig
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        AiServerConfig.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.agent != null && $Object.hasOwnProperty.call(message, "agent")) {
                let error = $root.p2p.AiAgentConfig.verify(message.agent, _depth + 1);
                if (error)
                    return "agent." + error;
            }
            if (message.perChatCoinCost != null && $Object.hasOwnProperty.call(message, "perChatCoinCost"))
                if (typeof message.perChatCoinCost !== "number")
                    return "perChatCoinCost: number expected";
            return null;
        };

        /**
         * Creates an AiServerConfig message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof p2p.AiServerConfig
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {p2p.AiServerConfig} AiServerConfig
         */
        AiServerConfig.fromObject = function (object, _depth) {
            if (object instanceof $root.p2p.AiServerConfig)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".p2p.AiServerConfig: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.p2p.AiServerConfig();
            if (object.agent != null) {
                if (!$util.isObject(object.agent))
                    throw $TypeError(".p2p.AiServerConfig.agent: object expected");
                message.agent = $root.p2p.AiAgentConfig.fromObject(object.agent, _depth + 1);
            }
            if (object.perChatCoinCost != null)
                if (!$Object.is($Number(object.perChatCoinCost), 0))
                    message.perChatCoinCost = $Number(object.perChatCoinCost);
            return message;
        };

        /**
         * Creates a plain object from an AiServerConfig message. Also converts values to other types if specified.
         * @function toObject
         * @memberof p2p.AiServerConfig
         * @static
         * @param {p2p.AiServerConfig} message AiServerConfig
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        AiServerConfig.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults) {
                object.agent = null;
                object.perChatCoinCost = 0;
            }
            if (message.agent != null && $Object.hasOwnProperty.call(message, "agent"))
                object.agent = $root.p2p.AiAgentConfig.toObject(message.agent, options, _depth + 1);
            if (message.perChatCoinCost != null && $Object.hasOwnProperty.call(message, "perChatCoinCost"))
                object.perChatCoinCost = options.json && !$isFinite(message.perChatCoinCost) ? $String(message.perChatCoinCost) : message.perChatCoinCost;
            return object;
        };

        /**
         * Converts this AiServerConfig to JSON.
         * @function toJSON
         * @memberof p2p.AiServerConfig
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        AiServerConfig.prototype.toJSON = function() {
            return AiServerConfig.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for AiServerConfig
         * @function getTypeUrl
         * @memberof p2p.AiServerConfig
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        AiServerConfig.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/p2p.AiServerConfig";
        };

        return AiServerConfig;
    })();

    p2p.AiAgentConfig = (function() {

        /**
         * Properties of an AiAgentConfig.
         * @typedef {Object} p2p.AiAgentConfig.$Properties
         * @property {string|null} [baseUrl] AiAgentConfig baseUrl
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of an AiAgentConfig.
         * @memberof p2p
         * @interface IAiAgentConfig
         * @augments p2p.AiAgentConfig.$Properties
         * @deprecated Use p2p.AiAgentConfig.$Properties instead.
         */

        /**
         * Shape of an AiAgentConfig.
         * @typedef {p2p.AiAgentConfig.$Properties} p2p.AiAgentConfig.$Shape
         */

        /**
         * Constructs a new AiAgentConfig.
         * @memberof p2p
         * @classdesc Represents an AiAgentConfig.
         * @constructor
         * @param {p2p.AiAgentConfig.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const AiAgentConfig = function (properties) {
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * AiAgentConfig baseUrl.
         * @member {string} baseUrl
         * @memberof p2p.AiAgentConfig
         * @instance
         */
        AiAgentConfig.prototype.baseUrl = "";

        /**
         * Creates a new AiAgentConfig instance using the specified properties.
         * @function create
         * @memberof p2p.AiAgentConfig
         * @static
         * @param {p2p.AiAgentConfig.$Properties=} [properties] Properties to set
         * @returns {p2p.AiAgentConfig} AiAgentConfig instance
         * @type {{
         *   (properties: p2p.AiAgentConfig.$Shape): p2p.AiAgentConfig & p2p.AiAgentConfig.$Shape;
         *   (properties?: p2p.AiAgentConfig.$Properties): p2p.AiAgentConfig;
         * }}
         */
        AiAgentConfig.create = function(properties) {
            return new AiAgentConfig(properties);
        };

        /**
         * Encodes the specified AiAgentConfig message. Does not implicitly {@link p2p.AiAgentConfig.verify|verify} messages.
         * @function encode
         * @memberof p2p.AiAgentConfig
         * @static
         * @param {p2p.AiAgentConfig.$Properties} message AiAgentConfig message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        AiAgentConfig.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.baseUrl != null && $Object.hasOwnProperty.call(message, "baseUrl") && message.baseUrl !== "")
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.baseUrl);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified AiAgentConfig message, length delimited. Does not implicitly {@link p2p.AiAgentConfig.verify|verify} messages.
         * @function encodeDelimited
         * @memberof p2p.AiAgentConfig
         * @static
         * @param {p2p.AiAgentConfig.$Properties} message AiAgentConfig message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        AiAgentConfig.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes an AiAgentConfig message from the specified reader or buffer.
         * @function decode
         * @memberof p2p.AiAgentConfig
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {p2p.AiAgentConfig & p2p.AiAgentConfig.$Shape} AiAgentConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        AiAgentConfig.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.p2p.AiAgentConfig();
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
                            message.baseUrl = value;
                        else
                            delete message.baseUrl;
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
         * Decodes an AiAgentConfig message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof p2p.AiAgentConfig
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {p2p.AiAgentConfig & p2p.AiAgentConfig.$Shape} AiAgentConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        AiAgentConfig.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies an AiAgentConfig message.
         * @function verify
         * @memberof p2p.AiAgentConfig
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        AiAgentConfig.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.baseUrl != null && $Object.hasOwnProperty.call(message, "baseUrl"))
                if (!$util.isString(message.baseUrl))
                    return "baseUrl: string expected";
            return null;
        };

        /**
         * Creates an AiAgentConfig message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof p2p.AiAgentConfig
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {p2p.AiAgentConfig} AiAgentConfig
         */
        AiAgentConfig.fromObject = function (object, _depth) {
            if (object instanceof $root.p2p.AiAgentConfig)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".p2p.AiAgentConfig: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.p2p.AiAgentConfig();
            if (object.baseUrl != null)
                if (typeof object.baseUrl !== "string" || object.baseUrl.length)
                    message.baseUrl = $String(object.baseUrl);
            return message;
        };

        /**
         * Creates a plain object from an AiAgentConfig message. Also converts values to other types if specified.
         * @function toObject
         * @memberof p2p.AiAgentConfig
         * @static
         * @param {p2p.AiAgentConfig} message AiAgentConfig
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        AiAgentConfig.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.defaults)
                object.baseUrl = "";
            if (message.baseUrl != null && $Object.hasOwnProperty.call(message, "baseUrl"))
                object.baseUrl = message.baseUrl;
            return object;
        };

        /**
         * Converts this AiAgentConfig to JSON.
         * @function toJSON
         * @memberof p2p.AiAgentConfig
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        AiAgentConfig.prototype.toJSON = function() {
            return AiAgentConfig.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for AiAgentConfig
         * @function getTypeUrl
         * @memberof p2p.AiAgentConfig
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        AiAgentConfig.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/p2p.AiAgentConfig";
        };

        return AiAgentConfig;
    })();

    p2p.UserServerConfig = (function() {

        /**
         * Properties of a UserServerConfig.
         * @typedef {Object} p2p.UserServerConfig.$Properties
         * @property {string|null} [peerId] UserServerConfig peerId
         * @property {string|null} [webPeerId] UserServerConfig webPeerId
         * @property {Array.<string>|null} [webPeerAddrs] UserServerConfig webPeerAddrs
         * @property {number|null} [inviterCoin] UserServerConfig inviterCoin
         * @property {number|null} [inviteeCoin] UserServerConfig inviteeCoin
         * @property {number|null} [inviterFeedbackDuration] UserServerConfig inviterFeedbackDuration
         * @property {"peerId"} [_peerId] UserServerConfig _peerId
         * @property {"webPeerId"} [_webPeerId] UserServerConfig _webPeerId
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a UserServerConfig.
         * @memberof p2p
         * @interface IUserServerConfig
         * @augments p2p.UserServerConfig.$Properties
         * @deprecated Use p2p.UserServerConfig.$Properties instead.
         */

        /**
         * Narrowed shape of a UserServerConfig.
         * @typedef {{
         *   peerId?: string|null;
         *   webPeerId?: string|null;
         *   webPeerAddrs?: Array.<string>|null;
         *   inviterCoin?: number|null;
         *   inviteeCoin?: number|null;
         *   inviterFeedbackDuration?: number|null;
         *   $unknowns?: Array.<Uint8Array>;
         * } & (
         *   ({ _peerId?: undefined; peerId?: null }|{ _peerId?: "peerId"; peerId: string })
         * ) & (
         *   ({ _webPeerId?: undefined; webPeerId?: null }|{ _webPeerId?: "webPeerId"; webPeerId: string })
         * )} p2p.UserServerConfig.$Shape
         */

        /**
         * Constructs a new UserServerConfig.
         * @memberof p2p
         * @classdesc Represents a UserServerConfig.
         * @constructor
         * @param {p2p.UserServerConfig.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const UserServerConfig = function (properties) {
            this.webPeerAddrs = [];
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * UserServerConfig peerId.
         * @member {string|null|undefined} peerId
         * @memberof p2p.UserServerConfig
         * @instance
         */
        UserServerConfig.prototype.peerId = null;

        /**
         * UserServerConfig webPeerId.
         * @member {string|null|undefined} webPeerId
         * @memberof p2p.UserServerConfig
         * @instance
         */
        UserServerConfig.prototype.webPeerId = null;

        /**
         * UserServerConfig webPeerAddrs.
         * @member {Array.<string>} webPeerAddrs
         * @memberof p2p.UserServerConfig
         * @instance
         */
        UserServerConfig.prototype.webPeerAddrs = $util.emptyArray;

        /**
         * UserServerConfig inviterCoin.
         * @member {number} inviterCoin
         * @memberof p2p.UserServerConfig
         * @instance
         */
        UserServerConfig.prototype.inviterCoin = 0;

        /**
         * UserServerConfig inviteeCoin.
         * @member {number} inviteeCoin
         * @memberof p2p.UserServerConfig
         * @instance
         */
        UserServerConfig.prototype.inviteeCoin = 0;

        /**
         * UserServerConfig inviterFeedbackDuration.
         * @member {number} inviterFeedbackDuration
         * @memberof p2p.UserServerConfig
         * @instance
         */
        UserServerConfig.prototype.inviterFeedbackDuration = 0;

        // OneOf field names bound to virtual getters and setters
        let $oneOfFields;

        /**
         * UserServerConfig _peerId.
         * @member {"peerId"|undefined} _peerId
         * @memberof p2p.UserServerConfig
         * @instance
         */
        $Object.defineProperty(UserServerConfig.prototype, "_peerId", {
            get: $util.oneOfGetter($oneOfFields = ["peerId"]),
            set: $util.oneOfSetter($oneOfFields)
        });

        /**
         * UserServerConfig _webPeerId.
         * @member {"webPeerId"|undefined} _webPeerId
         * @memberof p2p.UserServerConfig
         * @instance
         */
        $Object.defineProperty(UserServerConfig.prototype, "_webPeerId", {
            get: $util.oneOfGetter($oneOfFields = ["webPeerId"]),
            set: $util.oneOfSetter($oneOfFields)
        });

        /**
         * Creates a new UserServerConfig instance using the specified properties.
         * @function create
         * @memberof p2p.UserServerConfig
         * @static
         * @param {p2p.UserServerConfig.$Properties=} [properties] Properties to set
         * @returns {p2p.UserServerConfig} UserServerConfig instance
         * @type {{
         *   (properties: p2p.UserServerConfig.$Shape): p2p.UserServerConfig & p2p.UserServerConfig.$Shape;
         *   (properties?: p2p.UserServerConfig.$Properties): p2p.UserServerConfig;
         * }}
         */
        UserServerConfig.create = function(properties) {
            return new UserServerConfig(properties);
        };

        /**
         * Encodes the specified UserServerConfig message. Does not implicitly {@link p2p.UserServerConfig.verify|verify} messages.
         * @function encode
         * @memberof p2p.UserServerConfig
         * @static
         * @param {p2p.UserServerConfig.$Properties} message UserServerConfig message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        UserServerConfig.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.peerId != null && $Object.hasOwnProperty.call(message, "peerId"))
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.peerId);
            if (message.webPeerId != null && $Object.hasOwnProperty.call(message, "webPeerId"))
                writer.uint32(/* id 3, wireType 2 =*/26).string(message.webPeerId);
            if (message.webPeerAddrs != null && message.webPeerAddrs.length)
                for (let i = 0; i < message.webPeerAddrs.length; ++i)
                    writer.uint32(/* id 4, wireType 2 =*/34).string(message.webPeerAddrs[i]);
            if (message.inviterCoin != null && $Object.hasOwnProperty.call(message, "inviterCoin") && !$Object.is(message.inviterCoin, 0))
                writer.uint32(/* id 120, wireType 5 =*/965).float(message.inviterCoin);
            if (message.inviteeCoin != null && $Object.hasOwnProperty.call(message, "inviteeCoin") && !$Object.is(message.inviteeCoin, 0))
                writer.uint32(/* id 121, wireType 5 =*/973).float(message.inviteeCoin);
            if (message.inviterFeedbackDuration != null && $Object.hasOwnProperty.call(message, "inviterFeedbackDuration") && message.inviterFeedbackDuration !== 0)
                writer.uint32(/* id 122, wireType 0 =*/976).int32(message.inviterFeedbackDuration);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified UserServerConfig message, length delimited. Does not implicitly {@link p2p.UserServerConfig.verify|verify} messages.
         * @function encodeDelimited
         * @memberof p2p.UserServerConfig
         * @static
         * @param {p2p.UserServerConfig.$Properties} message UserServerConfig message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        UserServerConfig.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a UserServerConfig message from the specified reader or buffer.
         * @function decode
         * @memberof p2p.UserServerConfig
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {p2p.UserServerConfig & p2p.UserServerConfig.$Shape} UserServerConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        UserServerConfig.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.p2p.UserServerConfig();
            while (reader.pos < end) {
                let start = reader.pos;
                let tag = reader.tag();
                if (tag === _end) {
                    _end = $undefined;
                    break;
                }
                let wireType = tag & 7;
                switch (tag >>>= 3) {
                case 2: {
                        if (wireType !== 2)
                            break;
                        message.peerId = reader.stringVerify();
                        message._peerId = "peerId";
                        continue;
                    }
                case 3: {
                        if (wireType !== 2)
                            break;
                        message.webPeerId = reader.stringVerify();
                        message._webPeerId = "webPeerId";
                        continue;
                    }
                case 4: {
                        if (wireType !== 2)
                            break;
                        if (!(message.webPeerAddrs && message.webPeerAddrs.length))
                            message.webPeerAddrs = [];
                        message.webPeerAddrs.push(reader.stringVerify());
                        continue;
                    }
                case 120: {
                        if (wireType !== 5)
                            break;
                        if (!$Object.is(value = reader.float(), 0))
                            message.inviterCoin = value;
                        else
                            delete message.inviterCoin;
                        continue;
                    }
                case 121: {
                        if (wireType !== 5)
                            break;
                        if (!$Object.is(value = reader.float(), 0))
                            message.inviteeCoin = value;
                        else
                            delete message.inviteeCoin;
                        continue;
                    }
                case 122: {
                        if (wireType !== 0)
                            break;
                        if (value = reader.int32())
                            message.inviterFeedbackDuration = value;
                        else
                            delete message.inviterFeedbackDuration;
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
         * Decodes a UserServerConfig message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof p2p.UserServerConfig
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {p2p.UserServerConfig & p2p.UserServerConfig.$Shape} UserServerConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        UserServerConfig.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a UserServerConfig message.
         * @function verify
         * @memberof p2p.UserServerConfig
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        UserServerConfig.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            let properties = {};
            if (message.peerId != null && $Object.hasOwnProperty.call(message, "peerId")) {
                properties._peerId = 1;
                if (!$util.isString(message.peerId))
                    return "peerId: string expected";
            }
            if (message.webPeerId != null && $Object.hasOwnProperty.call(message, "webPeerId")) {
                properties._webPeerId = 1;
                if (!$util.isString(message.webPeerId))
                    return "webPeerId: string expected";
            }
            if (message.webPeerAddrs != null && $Object.hasOwnProperty.call(message, "webPeerAddrs")) {
                if (!$Array.isArray(message.webPeerAddrs))
                    return "webPeerAddrs: array expected";
                for (let i = 0; i < message.webPeerAddrs.length; ++i)
                    if (!$util.isString(message.webPeerAddrs[i]))
                        return "webPeerAddrs: string[] expected";
            }
            if (message.inviterCoin != null && $Object.hasOwnProperty.call(message, "inviterCoin"))
                if (typeof message.inviterCoin !== "number")
                    return "inviterCoin: number expected";
            if (message.inviteeCoin != null && $Object.hasOwnProperty.call(message, "inviteeCoin"))
                if (typeof message.inviteeCoin !== "number")
                    return "inviteeCoin: number expected";
            if (message.inviterFeedbackDuration != null && $Object.hasOwnProperty.call(message, "inviterFeedbackDuration"))
                if (!$util.isInteger(message.inviterFeedbackDuration))
                    return "inviterFeedbackDuration: integer expected";
            return null;
        };

        /**
         * Creates a UserServerConfig message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof p2p.UserServerConfig
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {p2p.UserServerConfig} UserServerConfig
         */
        UserServerConfig.fromObject = function (object, _depth) {
            if (object instanceof $root.p2p.UserServerConfig)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".p2p.UserServerConfig: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.p2p.UserServerConfig();
            if (object.peerId != null)
                message.peerId = $String(object.peerId);
            if (object.webPeerId != null)
                message.webPeerId = $String(object.webPeerId);
            if (object.webPeerAddrs) {
                if (!$Array.isArray(object.webPeerAddrs))
                    throw $TypeError(".p2p.UserServerConfig.webPeerAddrs: array expected");
                message.webPeerAddrs = $Array(object.webPeerAddrs.length);
                for (let i = 0; i < object.webPeerAddrs.length; ++i)
                    message.webPeerAddrs[i] = $String(object.webPeerAddrs[i]);
            }
            if (object.inviterCoin != null)
                if (!$Object.is($Number(object.inviterCoin), 0))
                    message.inviterCoin = $Number(object.inviterCoin);
            if (object.inviteeCoin != null)
                if (!$Object.is($Number(object.inviteeCoin), 0))
                    message.inviteeCoin = $Number(object.inviteeCoin);
            if (object.inviterFeedbackDuration != null)
                if ($Number(object.inviterFeedbackDuration) !== 0)
                    message.inviterFeedbackDuration = object.inviterFeedbackDuration | 0;
            return message;
        };

        /**
         * Creates a plain object from a UserServerConfig message. Also converts values to other types if specified.
         * @function toObject
         * @memberof p2p.UserServerConfig
         * @static
         * @param {p2p.UserServerConfig} message UserServerConfig
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        UserServerConfig.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.arrays || options.defaults)
                object.webPeerAddrs = [];
            if (options.defaults) {
                object.inviterCoin = 0;
                object.inviteeCoin = 0;
                object.inviterFeedbackDuration = 0;
            }
            if (message.peerId != null && $Object.hasOwnProperty.call(message, "peerId")) {
                object.peerId = message.peerId;
                if (options.oneofs)
                    object._peerId = "peerId";
            }
            if (message.webPeerId != null && $Object.hasOwnProperty.call(message, "webPeerId")) {
                object.webPeerId = message.webPeerId;
                if (options.oneofs)
                    object._webPeerId = "webPeerId";
            }
            if (message.webPeerAddrs && message.webPeerAddrs.length) {
                object.webPeerAddrs = $Array(message.webPeerAddrs.length);
                for (let j = 0; j < message.webPeerAddrs.length; ++j)
                    object.webPeerAddrs[j] = message.webPeerAddrs[j];
            }
            if (message.inviterCoin != null && $Object.hasOwnProperty.call(message, "inviterCoin"))
                object.inviterCoin = options.json && !$isFinite(message.inviterCoin) ? $String(message.inviterCoin) : message.inviterCoin;
            if (message.inviteeCoin != null && $Object.hasOwnProperty.call(message, "inviteeCoin"))
                object.inviteeCoin = options.json && !$isFinite(message.inviteeCoin) ? $String(message.inviteeCoin) : message.inviteeCoin;
            if (message.inviterFeedbackDuration != null && $Object.hasOwnProperty.call(message, "inviterFeedbackDuration"))
                object.inviterFeedbackDuration = message.inviterFeedbackDuration;
            return object;
        };

        /**
         * Converts this UserServerConfig to JSON.
         * @function toJSON
         * @memberof p2p.UserServerConfig
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        UserServerConfig.prototype.toJSON = function() {
            return UserServerConfig.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for UserServerConfig
         * @function getTypeUrl
         * @memberof p2p.UserServerConfig
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        UserServerConfig.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/p2p.UserServerConfig";
        };

        return UserServerConfig;
    })();

    p2p.SourceConfig = (function() {

        /**
         * Properties of a SourceConfig.
         * @typedef {Object} p2p.SourceConfig.$Properties
         * @property {Array.<string>|null} [official] SourceConfig official
         * @property {Array.<string>|null} [great] SourceConfig great
         * @property {Array.<string>|null} [blockedAdd] SourceConfig blockedAdd
         * @property {Array.<string>|null} [blockedViewAndAdd] SourceConfig blockedViewAndAdd
         * @property {Array.<p2p.RegionSourceAccessPolicy.$Properties>|null} [regionAccessPolicies] SourceConfig regionAccessPolicies
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a SourceConfig.
         * @memberof p2p
         * @interface ISourceConfig
         * @augments p2p.SourceConfig.$Properties
         * @deprecated Use p2p.SourceConfig.$Properties instead.
         */

        /**
         * Shape of a SourceConfig.
         * @typedef {p2p.SourceConfig.$Properties} p2p.SourceConfig.$Shape
         */

        /**
         * Constructs a new SourceConfig.
         * @memberof p2p
         * @classdesc Represents a SourceConfig.
         * @constructor
         * @param {p2p.SourceConfig.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const SourceConfig = function (properties) {
            this.official = [];
            this.great = [];
            this.blockedAdd = [];
            this.blockedViewAndAdd = [];
            this.regionAccessPolicies = [];
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * SourceConfig official.
         * @member {Array.<string>} official
         * @memberof p2p.SourceConfig
         * @instance
         */
        SourceConfig.prototype.official = $util.emptyArray;

        /**
         * SourceConfig great.
         * @member {Array.<string>} great
         * @memberof p2p.SourceConfig
         * @instance
         */
        SourceConfig.prototype.great = $util.emptyArray;

        /**
         * SourceConfig blockedAdd.
         * @member {Array.<string>} blockedAdd
         * @memberof p2p.SourceConfig
         * @instance
         */
        SourceConfig.prototype.blockedAdd = $util.emptyArray;

        /**
         * SourceConfig blockedViewAndAdd.
         * @member {Array.<string>} blockedViewAndAdd
         * @memberof p2p.SourceConfig
         * @instance
         */
        SourceConfig.prototype.blockedViewAndAdd = $util.emptyArray;

        /**
         * SourceConfig regionAccessPolicies.
         * @member {Array.<p2p.RegionSourceAccessPolicy.$Properties>} regionAccessPolicies
         * @memberof p2p.SourceConfig
         * @instance
         */
        SourceConfig.prototype.regionAccessPolicies = $util.emptyArray;

        /**
         * Creates a new SourceConfig instance using the specified properties.
         * @function create
         * @memberof p2p.SourceConfig
         * @static
         * @param {p2p.SourceConfig.$Properties=} [properties] Properties to set
         * @returns {p2p.SourceConfig} SourceConfig instance
         * @type {{
         *   (properties: p2p.SourceConfig.$Shape): p2p.SourceConfig & p2p.SourceConfig.$Shape;
         *   (properties?: p2p.SourceConfig.$Properties): p2p.SourceConfig;
         * }}
         */
        SourceConfig.create = function(properties) {
            return new SourceConfig(properties);
        };

        /**
         * Encodes the specified SourceConfig message. Does not implicitly {@link p2p.SourceConfig.verify|verify} messages.
         * @function encode
         * @memberof p2p.SourceConfig
         * @static
         * @param {p2p.SourceConfig.$Properties} message SourceConfig message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SourceConfig.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.official != null && message.official.length)
                for (let i = 0; i < message.official.length; ++i)
                    writer.uint32(/* id 1, wireType 2 =*/10).string(message.official[i]);
            if (message.great != null && message.great.length)
                for (let i = 0; i < message.great.length; ++i)
                    writer.uint32(/* id 2, wireType 2 =*/18).string(message.great[i]);
            if (message.blockedAdd != null && message.blockedAdd.length)
                for (let i = 0; i < message.blockedAdd.length; ++i)
                    writer.uint32(/* id 3, wireType 2 =*/26).string(message.blockedAdd[i]);
            if (message.blockedViewAndAdd != null && message.blockedViewAndAdd.length)
                for (let i = 0; i < message.blockedViewAndAdd.length; ++i)
                    writer.uint32(/* id 4, wireType 2 =*/34).string(message.blockedViewAndAdd[i]);
            if (message.regionAccessPolicies != null && message.regionAccessPolicies.length)
                for (let i = 0; i < message.regionAccessPolicies.length; ++i)
                    $root.p2p.RegionSourceAccessPolicy.encode(message.regionAccessPolicies[i], writer.uint32(/* id 5, wireType 2 =*/42).fork(), _depth + 1).ldelim();
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified SourceConfig message, length delimited. Does not implicitly {@link p2p.SourceConfig.verify|verify} messages.
         * @function encodeDelimited
         * @memberof p2p.SourceConfig
         * @static
         * @param {p2p.SourceConfig.$Properties} message SourceConfig message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        SourceConfig.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a SourceConfig message from the specified reader or buffer.
         * @function decode
         * @memberof p2p.SourceConfig
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {p2p.SourceConfig & p2p.SourceConfig.$Shape} SourceConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SourceConfig.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.p2p.SourceConfig();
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
                        if (!(message.official && message.official.length))
                            message.official = [];
                        message.official.push(reader.stringVerify());
                        continue;
                    }
                case 2: {
                        if (wireType !== 2)
                            break;
                        if (!(message.great && message.great.length))
                            message.great = [];
                        message.great.push(reader.stringVerify());
                        continue;
                    }
                case 3: {
                        if (wireType !== 2)
                            break;
                        if (!(message.blockedAdd && message.blockedAdd.length))
                            message.blockedAdd = [];
                        message.blockedAdd.push(reader.stringVerify());
                        continue;
                    }
                case 4: {
                        if (wireType !== 2)
                            break;
                        if (!(message.blockedViewAndAdd && message.blockedViewAndAdd.length))
                            message.blockedViewAndAdd = [];
                        message.blockedViewAndAdd.push(reader.stringVerify());
                        continue;
                    }
                case 5: {
                        if (wireType !== 2)
                            break;
                        if (!(message.regionAccessPolicies && message.regionAccessPolicies.length))
                            message.regionAccessPolicies = [];
                        message.regionAccessPolicies.push($root.p2p.RegionSourceAccessPolicy.decode(reader, reader.size(), $undefined, _depth + 1));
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
         * Decodes a SourceConfig message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof p2p.SourceConfig
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {p2p.SourceConfig & p2p.SourceConfig.$Shape} SourceConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        SourceConfig.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a SourceConfig message.
         * @function verify
         * @memberof p2p.SourceConfig
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        SourceConfig.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.official != null && $Object.hasOwnProperty.call(message, "official")) {
                if (!$Array.isArray(message.official))
                    return "official: array expected";
                for (let i = 0; i < message.official.length; ++i)
                    if (!$util.isString(message.official[i]))
                        return "official: string[] expected";
            }
            if (message.great != null && $Object.hasOwnProperty.call(message, "great")) {
                if (!$Array.isArray(message.great))
                    return "great: array expected";
                for (let i = 0; i < message.great.length; ++i)
                    if (!$util.isString(message.great[i]))
                        return "great: string[] expected";
            }
            if (message.blockedAdd != null && $Object.hasOwnProperty.call(message, "blockedAdd")) {
                if (!$Array.isArray(message.blockedAdd))
                    return "blockedAdd: array expected";
                for (let i = 0; i < message.blockedAdd.length; ++i)
                    if (!$util.isString(message.blockedAdd[i]))
                        return "blockedAdd: string[] expected";
            }
            if (message.blockedViewAndAdd != null && $Object.hasOwnProperty.call(message, "blockedViewAndAdd")) {
                if (!$Array.isArray(message.blockedViewAndAdd))
                    return "blockedViewAndAdd: array expected";
                for (let i = 0; i < message.blockedViewAndAdd.length; ++i)
                    if (!$util.isString(message.blockedViewAndAdd[i]))
                        return "blockedViewAndAdd: string[] expected";
            }
            if (message.regionAccessPolicies != null && $Object.hasOwnProperty.call(message, "regionAccessPolicies")) {
                if (!$Array.isArray(message.regionAccessPolicies))
                    return "regionAccessPolicies: array expected";
                for (let i = 0; i < message.regionAccessPolicies.length; ++i) {
                    let error = $root.p2p.RegionSourceAccessPolicy.verify(message.regionAccessPolicies[i], _depth + 1);
                    if (error)
                        return "regionAccessPolicies." + error;
                }
            }
            return null;
        };

        /**
         * Creates a SourceConfig message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof p2p.SourceConfig
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {p2p.SourceConfig} SourceConfig
         */
        SourceConfig.fromObject = function (object, _depth) {
            if (object instanceof $root.p2p.SourceConfig)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".p2p.SourceConfig: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.p2p.SourceConfig();
            if (object.official) {
                if (!$Array.isArray(object.official))
                    throw $TypeError(".p2p.SourceConfig.official: array expected");
                message.official = $Array(object.official.length);
                for (let i = 0; i < object.official.length; ++i)
                    message.official[i] = $String(object.official[i]);
            }
            if (object.great) {
                if (!$Array.isArray(object.great))
                    throw $TypeError(".p2p.SourceConfig.great: array expected");
                message.great = $Array(object.great.length);
                for (let i = 0; i < object.great.length; ++i)
                    message.great[i] = $String(object.great[i]);
            }
            if (object.blockedAdd) {
                if (!$Array.isArray(object.blockedAdd))
                    throw $TypeError(".p2p.SourceConfig.blockedAdd: array expected");
                message.blockedAdd = $Array(object.blockedAdd.length);
                for (let i = 0; i < object.blockedAdd.length; ++i)
                    message.blockedAdd[i] = $String(object.blockedAdd[i]);
            }
            if (object.blockedViewAndAdd) {
                if (!$Array.isArray(object.blockedViewAndAdd))
                    throw $TypeError(".p2p.SourceConfig.blockedViewAndAdd: array expected");
                message.blockedViewAndAdd = $Array(object.blockedViewAndAdd.length);
                for (let i = 0; i < object.blockedViewAndAdd.length; ++i)
                    message.blockedViewAndAdd[i] = $String(object.blockedViewAndAdd[i]);
            }
            if (object.regionAccessPolicies) {
                if (!$Array.isArray(object.regionAccessPolicies))
                    throw $TypeError(".p2p.SourceConfig.regionAccessPolicies: array expected");
                message.regionAccessPolicies = $Array(object.regionAccessPolicies.length);
                for (let i = 0; i < object.regionAccessPolicies.length; ++i) {
                    if (!$util.isObject(object.regionAccessPolicies[i]))
                        throw $TypeError(".p2p.SourceConfig.regionAccessPolicies: object expected");
                    message.regionAccessPolicies[i] = $root.p2p.RegionSourceAccessPolicy.fromObject(object.regionAccessPolicies[i], _depth + 1);
                }
            }
            return message;
        };

        /**
         * Creates a plain object from a SourceConfig message. Also converts values to other types if specified.
         * @function toObject
         * @memberof p2p.SourceConfig
         * @static
         * @param {p2p.SourceConfig} message SourceConfig
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        SourceConfig.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.arrays || options.defaults) {
                object.official = [];
                object.great = [];
                object.blockedAdd = [];
                object.blockedViewAndAdd = [];
                object.regionAccessPolicies = [];
            }
            if (message.official && message.official.length) {
                object.official = $Array(message.official.length);
                for (let j = 0; j < message.official.length; ++j)
                    object.official[j] = message.official[j];
            }
            if (message.great && message.great.length) {
                object.great = $Array(message.great.length);
                for (let j = 0; j < message.great.length; ++j)
                    object.great[j] = message.great[j];
            }
            if (message.blockedAdd && message.blockedAdd.length) {
                object.blockedAdd = $Array(message.blockedAdd.length);
                for (let j = 0; j < message.blockedAdd.length; ++j)
                    object.blockedAdd[j] = message.blockedAdd[j];
            }
            if (message.blockedViewAndAdd && message.blockedViewAndAdd.length) {
                object.blockedViewAndAdd = $Array(message.blockedViewAndAdd.length);
                for (let j = 0; j < message.blockedViewAndAdd.length; ++j)
                    object.blockedViewAndAdd[j] = message.blockedViewAndAdd[j];
            }
            if (message.regionAccessPolicies && message.regionAccessPolicies.length) {
                object.regionAccessPolicies = $Array(message.regionAccessPolicies.length);
                for (let j = 0; j < message.regionAccessPolicies.length; ++j)
                    object.regionAccessPolicies[j] = $root.p2p.RegionSourceAccessPolicy.toObject(message.regionAccessPolicies[j], options, _depth + 1);
            }
            return object;
        };

        /**
         * Converts this SourceConfig to JSON.
         * @function toJSON
         * @memberof p2p.SourceConfig
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        SourceConfig.prototype.toJSON = function() {
            return SourceConfig.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for SourceConfig
         * @function getTypeUrl
         * @memberof p2p.SourceConfig
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        SourceConfig.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/p2p.SourceConfig";
        };

        return SourceConfig;
    })();

    p2p.RegionSourceAccessPolicy = (function() {

        /**
         * Properties of a RegionSourceAccessPolicy.
         * @typedef {Object} p2p.RegionSourceAccessPolicy.$Properties
         * @property {string|null} [countryCode] RegionSourceAccessPolicy countryCode
         * @property {Array.<string>|null} [allowedAdd] RegionSourceAccessPolicy allowedAdd
         * @property {Array.<string>|null} [allowedViewAndAdd] RegionSourceAccessPolicy allowedViewAndAdd
         * @property {Array.<string>|null} [blockedAdd] RegionSourceAccessPolicy blockedAdd
         * @property {Array.<string>|null} [blockedViewAndAdd] RegionSourceAccessPolicy blockedViewAndAdd
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */

        /**
         * Properties of a RegionSourceAccessPolicy.
         * @memberof p2p
         * @interface IRegionSourceAccessPolicy
         * @augments p2p.RegionSourceAccessPolicy.$Properties
         * @deprecated Use p2p.RegionSourceAccessPolicy.$Properties instead.
         */

        /**
         * Shape of a RegionSourceAccessPolicy.
         * @typedef {p2p.RegionSourceAccessPolicy.$Properties} p2p.RegionSourceAccessPolicy.$Shape
         */

        /**
         * Constructs a new RegionSourceAccessPolicy.
         * @memberof p2p
         * @classdesc Represents a RegionSourceAccessPolicy.
         * @constructor
         * @param {p2p.RegionSourceAccessPolicy.$Properties=} [properties] Properties to set
         * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
         */
        const RegionSourceAccessPolicy = function (properties) {
            this.allowedAdd = [];
            this.allowedViewAndAdd = [];
            this.blockedAdd = [];
            this.blockedViewAndAdd = [];
            if (properties)
                for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null && keys[i] !== "__proto__")
                        this[keys[i]] = properties[keys[i]];
        };

        /**
         * RegionSourceAccessPolicy countryCode.
         * @member {string} countryCode
         * @memberof p2p.RegionSourceAccessPolicy
         * @instance
         */
        RegionSourceAccessPolicy.prototype.countryCode = "";

        /**
         * RegionSourceAccessPolicy allowedAdd.
         * @member {Array.<string>} allowedAdd
         * @memberof p2p.RegionSourceAccessPolicy
         * @instance
         */
        RegionSourceAccessPolicy.prototype.allowedAdd = $util.emptyArray;

        /**
         * RegionSourceAccessPolicy allowedViewAndAdd.
         * @member {Array.<string>} allowedViewAndAdd
         * @memberof p2p.RegionSourceAccessPolicy
         * @instance
         */
        RegionSourceAccessPolicy.prototype.allowedViewAndAdd = $util.emptyArray;

        /**
         * RegionSourceAccessPolicy blockedAdd.
         * @member {Array.<string>} blockedAdd
         * @memberof p2p.RegionSourceAccessPolicy
         * @instance
         */
        RegionSourceAccessPolicy.prototype.blockedAdd = $util.emptyArray;

        /**
         * RegionSourceAccessPolicy blockedViewAndAdd.
         * @member {Array.<string>} blockedViewAndAdd
         * @memberof p2p.RegionSourceAccessPolicy
         * @instance
         */
        RegionSourceAccessPolicy.prototype.blockedViewAndAdd = $util.emptyArray;

        /**
         * Creates a new RegionSourceAccessPolicy instance using the specified properties.
         * @function create
         * @memberof p2p.RegionSourceAccessPolicy
         * @static
         * @param {p2p.RegionSourceAccessPolicy.$Properties=} [properties] Properties to set
         * @returns {p2p.RegionSourceAccessPolicy} RegionSourceAccessPolicy instance
         * @type {{
         *   (properties: p2p.RegionSourceAccessPolicy.$Shape): p2p.RegionSourceAccessPolicy & p2p.RegionSourceAccessPolicy.$Shape;
         *   (properties?: p2p.RegionSourceAccessPolicy.$Properties): p2p.RegionSourceAccessPolicy;
         * }}
         */
        RegionSourceAccessPolicy.create = function(properties) {
            return new RegionSourceAccessPolicy(properties);
        };

        /**
         * Encodes the specified RegionSourceAccessPolicy message. Does not implicitly {@link p2p.RegionSourceAccessPolicy.verify|verify} messages.
         * @function encode
         * @memberof p2p.RegionSourceAccessPolicy
         * @static
         * @param {p2p.RegionSourceAccessPolicy.$Properties} message RegionSourceAccessPolicy message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        RegionSourceAccessPolicy.encode = function (message, writer, _depth) {
            if (!writer)
                writer = $Writer.create();
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            if (message.countryCode != null && $Object.hasOwnProperty.call(message, "countryCode") && message.countryCode !== "")
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.countryCode);
            if (message.allowedAdd != null && message.allowedAdd.length)
                for (let i = 0; i < message.allowedAdd.length; ++i)
                    writer.uint32(/* id 2, wireType 2 =*/18).string(message.allowedAdd[i]);
            if (message.allowedViewAndAdd != null && message.allowedViewAndAdd.length)
                for (let i = 0; i < message.allowedViewAndAdd.length; ++i)
                    writer.uint32(/* id 3, wireType 2 =*/26).string(message.allowedViewAndAdd[i]);
            if (message.blockedAdd != null && message.blockedAdd.length)
                for (let i = 0; i < message.blockedAdd.length; ++i)
                    writer.uint32(/* id 4, wireType 2 =*/34).string(message.blockedAdd[i]);
            if (message.blockedViewAndAdd != null && message.blockedViewAndAdd.length)
                for (let i = 0; i < message.blockedViewAndAdd.length; ++i)
                    writer.uint32(/* id 5, wireType 2 =*/42).string(message.blockedViewAndAdd[i]);
            if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                for (let i = 0; i < message.$unknowns.length; ++i)
                    writer.raw(message.$unknowns[i]);
            return writer;
        };

        /**
         * Encodes the specified RegionSourceAccessPolicy message, length delimited. Does not implicitly {@link p2p.RegionSourceAccessPolicy.verify|verify} messages.
         * @function encodeDelimited
         * @memberof p2p.RegionSourceAccessPolicy
         * @static
         * @param {p2p.RegionSourceAccessPolicy.$Properties} message RegionSourceAccessPolicy message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        RegionSourceAccessPolicy.encodeDelimited = function(message, writer) {
            return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
        };

        /**
         * Decodes a RegionSourceAccessPolicy message from the specified reader or buffer.
         * @function decode
         * @memberof p2p.RegionSourceAccessPolicy
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {p2p.RegionSourceAccessPolicy & p2p.RegionSourceAccessPolicy.$Shape} RegionSourceAccessPolicy
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        RegionSourceAccessPolicy.decode = function (reader, length, _end, _depth, _target) {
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
            message = _target || new $root.p2p.RegionSourceAccessPolicy();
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
                            message.countryCode = value;
                        else
                            delete message.countryCode;
                        continue;
                    }
                case 2: {
                        if (wireType !== 2)
                            break;
                        if (!(message.allowedAdd && message.allowedAdd.length))
                            message.allowedAdd = [];
                        message.allowedAdd.push(reader.stringVerify());
                        continue;
                    }
                case 3: {
                        if (wireType !== 2)
                            break;
                        if (!(message.allowedViewAndAdd && message.allowedViewAndAdd.length))
                            message.allowedViewAndAdd = [];
                        message.allowedViewAndAdd.push(reader.stringVerify());
                        continue;
                    }
                case 4: {
                        if (wireType !== 2)
                            break;
                        if (!(message.blockedAdd && message.blockedAdd.length))
                            message.blockedAdd = [];
                        message.blockedAdd.push(reader.stringVerify());
                        continue;
                    }
                case 5: {
                        if (wireType !== 2)
                            break;
                        if (!(message.blockedViewAndAdd && message.blockedViewAndAdd.length))
                            message.blockedViewAndAdd = [];
                        message.blockedViewAndAdd.push(reader.stringVerify());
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
         * Decodes a RegionSourceAccessPolicy message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof p2p.RegionSourceAccessPolicy
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {p2p.RegionSourceAccessPolicy & p2p.RegionSourceAccessPolicy.$Shape} RegionSourceAccessPolicy
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        RegionSourceAccessPolicy.decodeDelimited = function(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.size());
        };

        /**
         * Verifies a RegionSourceAccessPolicy message.
         * @function verify
         * @memberof p2p.RegionSourceAccessPolicy
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        RegionSourceAccessPolicy.verify = function (message, _depth) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                return "max depth exceeded";
            if (message.countryCode != null && $Object.hasOwnProperty.call(message, "countryCode"))
                if (!$util.isString(message.countryCode))
                    return "countryCode: string expected";
            if (message.allowedAdd != null && $Object.hasOwnProperty.call(message, "allowedAdd")) {
                if (!$Array.isArray(message.allowedAdd))
                    return "allowedAdd: array expected";
                for (let i = 0; i < message.allowedAdd.length; ++i)
                    if (!$util.isString(message.allowedAdd[i]))
                        return "allowedAdd: string[] expected";
            }
            if (message.allowedViewAndAdd != null && $Object.hasOwnProperty.call(message, "allowedViewAndAdd")) {
                if (!$Array.isArray(message.allowedViewAndAdd))
                    return "allowedViewAndAdd: array expected";
                for (let i = 0; i < message.allowedViewAndAdd.length; ++i)
                    if (!$util.isString(message.allowedViewAndAdd[i]))
                        return "allowedViewAndAdd: string[] expected";
            }
            if (message.blockedAdd != null && $Object.hasOwnProperty.call(message, "blockedAdd")) {
                if (!$Array.isArray(message.blockedAdd))
                    return "blockedAdd: array expected";
                for (let i = 0; i < message.blockedAdd.length; ++i)
                    if (!$util.isString(message.blockedAdd[i]))
                        return "blockedAdd: string[] expected";
            }
            if (message.blockedViewAndAdd != null && $Object.hasOwnProperty.call(message, "blockedViewAndAdd")) {
                if (!$Array.isArray(message.blockedViewAndAdd))
                    return "blockedViewAndAdd: array expected";
                for (let i = 0; i < message.blockedViewAndAdd.length; ++i)
                    if (!$util.isString(message.blockedViewAndAdd[i]))
                        return "blockedViewAndAdd: string[] expected";
            }
            return null;
        };

        /**
         * Creates a RegionSourceAccessPolicy message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof p2p.RegionSourceAccessPolicy
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {p2p.RegionSourceAccessPolicy} RegionSourceAccessPolicy
         */
        RegionSourceAccessPolicy.fromObject = function (object, _depth) {
            if (object instanceof $root.p2p.RegionSourceAccessPolicy)
                return object;
            if (!$util.isObject(object))
                throw $TypeError(".p2p.RegionSourceAccessPolicy: object expected");
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let message = new $root.p2p.RegionSourceAccessPolicy();
            if (object.countryCode != null)
                if (typeof object.countryCode !== "string" || object.countryCode.length)
                    message.countryCode = $String(object.countryCode);
            if (object.allowedAdd) {
                if (!$Array.isArray(object.allowedAdd))
                    throw $TypeError(".p2p.RegionSourceAccessPolicy.allowedAdd: array expected");
                message.allowedAdd = $Array(object.allowedAdd.length);
                for (let i = 0; i < object.allowedAdd.length; ++i)
                    message.allowedAdd[i] = $String(object.allowedAdd[i]);
            }
            if (object.allowedViewAndAdd) {
                if (!$Array.isArray(object.allowedViewAndAdd))
                    throw $TypeError(".p2p.RegionSourceAccessPolicy.allowedViewAndAdd: array expected");
                message.allowedViewAndAdd = $Array(object.allowedViewAndAdd.length);
                for (let i = 0; i < object.allowedViewAndAdd.length; ++i)
                    message.allowedViewAndAdd[i] = $String(object.allowedViewAndAdd[i]);
            }
            if (object.blockedAdd) {
                if (!$Array.isArray(object.blockedAdd))
                    throw $TypeError(".p2p.RegionSourceAccessPolicy.blockedAdd: array expected");
                message.blockedAdd = $Array(object.blockedAdd.length);
                for (let i = 0; i < object.blockedAdd.length; ++i)
                    message.blockedAdd[i] = $String(object.blockedAdd[i]);
            }
            if (object.blockedViewAndAdd) {
                if (!$Array.isArray(object.blockedViewAndAdd))
                    throw $TypeError(".p2p.RegionSourceAccessPolicy.blockedViewAndAdd: array expected");
                message.blockedViewAndAdd = $Array(object.blockedViewAndAdd.length);
                for (let i = 0; i < object.blockedViewAndAdd.length; ++i)
                    message.blockedViewAndAdd[i] = $String(object.blockedViewAndAdd[i]);
            }
            return message;
        };

        /**
         * Creates a plain object from a RegionSourceAccessPolicy message. Also converts values to other types if specified.
         * @function toObject
         * @memberof p2p.RegionSourceAccessPolicy
         * @static
         * @param {p2p.RegionSourceAccessPolicy} message RegionSourceAccessPolicy
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        RegionSourceAccessPolicy.toObject = function (message, options, _depth) {
            if (!options)
                options = {};
            if (_depth === $undefined)
                _depth = 0;
            if (_depth > $util.recursionLimit)
                throw $Error("max depth exceeded");
            let object = {};
            if (options.arrays || options.defaults) {
                object.allowedAdd = [];
                object.allowedViewAndAdd = [];
                object.blockedAdd = [];
                object.blockedViewAndAdd = [];
            }
            if (options.defaults)
                object.countryCode = "";
            if (message.countryCode != null && $Object.hasOwnProperty.call(message, "countryCode"))
                object.countryCode = message.countryCode;
            if (message.allowedAdd && message.allowedAdd.length) {
                object.allowedAdd = $Array(message.allowedAdd.length);
                for (let j = 0; j < message.allowedAdd.length; ++j)
                    object.allowedAdd[j] = message.allowedAdd[j];
            }
            if (message.allowedViewAndAdd && message.allowedViewAndAdd.length) {
                object.allowedViewAndAdd = $Array(message.allowedViewAndAdd.length);
                for (let j = 0; j < message.allowedViewAndAdd.length; ++j)
                    object.allowedViewAndAdd[j] = message.allowedViewAndAdd[j];
            }
            if (message.blockedAdd && message.blockedAdd.length) {
                object.blockedAdd = $Array(message.blockedAdd.length);
                for (let j = 0; j < message.blockedAdd.length; ++j)
                    object.blockedAdd[j] = message.blockedAdd[j];
            }
            if (message.blockedViewAndAdd && message.blockedViewAndAdd.length) {
                object.blockedViewAndAdd = $Array(message.blockedViewAndAdd.length);
                for (let j = 0; j < message.blockedViewAndAdd.length; ++j)
                    object.blockedViewAndAdd[j] = message.blockedViewAndAdd[j];
            }
            return object;
        };

        /**
         * Converts this RegionSourceAccessPolicy to JSON.
         * @function toJSON
         * @memberof p2p.RegionSourceAccessPolicy
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        RegionSourceAccessPolicy.prototype.toJSON = function() {
            return RegionSourceAccessPolicy.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the type url for RegionSourceAccessPolicy
         * @function getTypeUrl
         * @memberof p2p.RegionSourceAccessPolicy
         * @static
         * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns {string} The type url
         */
        RegionSourceAccessPolicy.getTypeUrl = function(prefix) {
            if (prefix === $undefined)
                prefix = "type.googleapis.com";
            return prefix + "/p2p.RegionSourceAccessPolicy";
        };

        return RegionSourceAccessPolicy;
    })();

    return p2p;
})();

export const common = $root.common = (() => {

    /**
     * Namespace common.
     * @exports common
     * @namespace
     */
    const common = {};

    common.PackageType = (function() {

        /**
         * Namespace PackageType.
         * @memberof common
         * @namespace
         */
        const PackageType = {};

        /**
         * Enum enum.
         * @name common.PackageType.Enum
         * @enum {number}
         * @property {number} NONE=0 NONE value
         */
        PackageType.Enum = (function() {
            const valuesById = $Object.create(null), values = $Object.create(valuesById);
            values[valuesById[0] = "NONE"] = 0;
            return values;
        })();

        return PackageType;
    })();

    return common;
})();

export {
  $root as default
};
