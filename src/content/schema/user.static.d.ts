import * as $protobuf from "protobufjs/minimal.js";
import Long = require("long");

/** Namespace user. */
export namespace user {

    /**
     * Properties of a UserServerRequest.
     * @deprecated Use user.UserServerRequest.$Properties instead.
     */
    interface IUserServerRequest extends user.UserServerRequest.$Properties {
    }

    /** Represents a UserServerRequest. */
    class UserServerRequest {

        /**
         * Constructs a new UserServerRequest.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.UserServerRequest.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** UserServerRequest clientTimestamp. */
        clientTimestamp: number;

        /** UserServerRequest deviceId. */
        deviceId: string;

        /** UserServerRequest clientId. */
        clientId: string;

        /** UserServerRequest connectRequest. */
        connectRequest?: (user.ConnectRequest.$Properties|null);

        /** UserServerRequest disconnectRequest. */
        disconnectRequest?: (user.DisconnectRequest.$Properties|null);

        /** UserServerRequest signInRequest. */
        signInRequest?: (user.SignInRequest.$Properties|null);

        /** UserServerRequest signOutRequest. */
        signOutRequest?: (user.SignOutRequest.$Properties|null);

        /** UserServerRequest pingRequest. */
        pingRequest?: (user.PingRequest.$Properties|null);

        /** UserServerRequest userDetailRequest. */
        userDetailRequest?: (user.UserDetailRequest.$Properties|null);

        /** UserServerRequest exchangeRewardRequest. */
        exchangeRewardRequest?: (user.ExchangeRewardRequest.$Properties|null);

        /** UserServerRequest buySceneRequest. */
        buySceneRequest?: (user.BuySceneRequest.$Properties|null);

        /** UserServerRequest buyAttachmentRequest. */
        buyAttachmentRequest?: (user.BuyAttachmentRequest.$Properties|null);

        /** UserServerRequest aiChatCostRequest. */
        aiChatCostRequest?: (user.AiChatCostRequest.$Properties|null);

        /** UserServerRequest request. */
        request?: ("connectRequest"|"disconnectRequest"|"signInRequest"|"signOutRequest"|"pingRequest"|"userDetailRequest"|"exchangeRewardRequest"|"buySceneRequest"|"buyAttachmentRequest"|"aiChatCostRequest");

        /**
         * Creates a new UserServerRequest instance using the specified properties.
         * @param [properties] Properties to set
         * @returns UserServerRequest instance
         */
        static create(properties: user.UserServerRequest.$Shape): user.UserServerRequest & user.UserServerRequest.$Shape;
        static create(properties?: user.UserServerRequest.$Properties): user.UserServerRequest;

        /**
         * Encodes the specified UserServerRequest message. Does not implicitly {@link user.UserServerRequest.verify|verify} messages.
         * @param message UserServerRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.UserServerRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified UserServerRequest message, length delimited. Does not implicitly {@link user.UserServerRequest.verify|verify} messages.
         * @param message UserServerRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.UserServerRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a UserServerRequest message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.UserServerRequest & user.UserServerRequest.$Shape} UserServerRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.UserServerRequest & user.UserServerRequest.$Shape;

        /**
         * Decodes a UserServerRequest message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.UserServerRequest & user.UserServerRequest.$Shape} UserServerRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.UserServerRequest & user.UserServerRequest.$Shape;

        /**
         * Verifies a UserServerRequest message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a UserServerRequest message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns UserServerRequest
         */
        static fromObject(object: { [k: string]: any }): user.UserServerRequest;

        /**
         * Creates a plain object from a UserServerRequest message. Also converts values to other types if specified.
         * @param message UserServerRequest
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.UserServerRequest, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this UserServerRequest to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for UserServerRequest
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace UserServerRequest {

        /** Properties of a UserServerRequest. */
        interface $Properties {

            /** UserServerRequest clientTimestamp */
            clientTimestamp?: (number|null);

            /** UserServerRequest deviceId */
            deviceId?: (string|null);

            /** UserServerRequest clientId */
            clientId?: (string|null);

            /** UserServerRequest connectRequest */
            connectRequest?: (user.ConnectRequest.$Properties|null);

            /** UserServerRequest disconnectRequest */
            disconnectRequest?: (user.DisconnectRequest.$Properties|null);

            /** UserServerRequest signInRequest */
            signInRequest?: (user.SignInRequest.$Properties|null);

            /** UserServerRequest signOutRequest */
            signOutRequest?: (user.SignOutRequest.$Properties|null);

            /** UserServerRequest pingRequest */
            pingRequest?: (user.PingRequest.$Properties|null);

            /** UserServerRequest userDetailRequest */
            userDetailRequest?: (user.UserDetailRequest.$Properties|null);

            /** UserServerRequest exchangeRewardRequest */
            exchangeRewardRequest?: (user.ExchangeRewardRequest.$Properties|null);

            /** UserServerRequest buySceneRequest */
            buySceneRequest?: (user.BuySceneRequest.$Properties|null);

            /** UserServerRequest buyAttachmentRequest */
            buyAttachmentRequest?: (user.BuyAttachmentRequest.$Properties|null);

            /** UserServerRequest aiChatCostRequest */
            aiChatCostRequest?: (user.AiChatCostRequest.$Properties|null);

            /** UserServerRequest request */
            request?: ("connectRequest"|"disconnectRequest"|"signInRequest"|"signOutRequest"|"pingRequest"|"userDetailRequest"|"exchangeRewardRequest"|"buySceneRequest"|"buyAttachmentRequest"|"aiChatCostRequest");

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Narrowed shape of a UserServerRequest. */
        type $Shape = {
          clientTimestamp?: number|null;
          deviceId?: string|null;
          clientId?: string|null;
          connectRequest?: user.ConnectRequest.$Shape|null;
          disconnectRequest?: user.DisconnectRequest.$Shape|null;
          signInRequest?: user.SignInRequest.$Shape|null;
          signOutRequest?: user.SignOutRequest.$Shape|null;
          pingRequest?: user.PingRequest.$Shape|null;
          userDetailRequest?: user.UserDetailRequest.$Shape|null;
          exchangeRewardRequest?: user.ExchangeRewardRequest.$Shape|null;
          buySceneRequest?: user.BuySceneRequest.$Shape|null;
          buyAttachmentRequest?: user.BuyAttachmentRequest.$Shape|null;
          aiChatCostRequest?: user.AiChatCostRequest.$Shape|null;
          $unknowns?: Uint8Array[];
        } & (
          ({ request?: undefined; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "connectRequest"; connectRequest: user.ConnectRequest.$Shape; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "disconnectRequest"; connectRequest?: null; disconnectRequest: user.DisconnectRequest.$Shape; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "signInRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest: user.SignInRequest.$Shape; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "signOutRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest: user.SignOutRequest.$Shape; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "pingRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest: user.PingRequest.$Shape; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "userDetailRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest: user.UserDetailRequest.$Shape; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "exchangeRewardRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest: user.ExchangeRewardRequest.$Shape; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "buySceneRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest: user.BuySceneRequest.$Shape; buyAttachmentRequest?: null; aiChatCostRequest?: null }|{ request?: "buyAttachmentRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest: user.BuyAttachmentRequest.$Shape; aiChatCostRequest?: null }|{ request?: "aiChatCostRequest"; connectRequest?: null; disconnectRequest?: null; signInRequest?: null; signOutRequest?: null; pingRequest?: null; userDetailRequest?: null; exchangeRewardRequest?: null; buySceneRequest?: null; buyAttachmentRequest?: null; aiChatCostRequest: user.AiChatCostRequest.$Shape })
        );
    }

    /**
     * Properties of a UserServerResponse.
     * @deprecated Use user.UserServerResponse.$Properties instead.
     */
    interface IUserServerResponse extends user.UserServerResponse.$Properties {
    }

    /** Represents a UserServerResponse. */
    class UserServerResponse {

        /**
         * Constructs a new UserServerResponse.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.UserServerResponse.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** UserServerResponse serverTimestamp. */
        serverTimestamp: number;

        /** UserServerResponse errorCode. */
        errorCode?: (user.ServerErrorCode.$Properties|null);

        /** UserServerResponse connectResponse. */
        connectResponse?: (user.ConnectResponse.$Properties|null);

        /** UserServerResponse disconnectResponse. */
        disconnectResponse?: (user.DisconnectResponse.$Properties|null);

        /** UserServerResponse signInResponse. */
        signInResponse?: (user.SignInResponse.$Properties|null);

        /** UserServerResponse signOutResponse. */
        signOutResponse?: (user.SignOutResponse.$Properties|null);

        /** UserServerResponse pingResponse. */
        pingResponse?: (user.PingResponse.$Properties|null);

        /** UserServerResponse userDetailResponse. */
        userDetailResponse?: (user.UserDetailResponse.$Properties|null);

        /** UserServerResponse exchangeRewardResponse. */
        exchangeRewardResponse?: (user.ExchangeRewardResponse.$Properties|null);

        /** UserServerResponse buyResourceResponse. */
        buyResourceResponse?: (user.BuyResourceResponse.$Properties|null);

        /** UserServerResponse response. */
        response?: ("connectResponse"|"disconnectResponse"|"signInResponse"|"signOutResponse"|"pingResponse"|"userDetailResponse"|"exchangeRewardResponse"|"buyResourceResponse");

        /**
         * Creates a new UserServerResponse instance using the specified properties.
         * @param [properties] Properties to set
         * @returns UserServerResponse instance
         */
        static create(properties: user.UserServerResponse.$Shape): user.UserServerResponse & user.UserServerResponse.$Shape;
        static create(properties?: user.UserServerResponse.$Properties): user.UserServerResponse;

        /**
         * Encodes the specified UserServerResponse message. Does not implicitly {@link user.UserServerResponse.verify|verify} messages.
         * @param message UserServerResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.UserServerResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified UserServerResponse message, length delimited. Does not implicitly {@link user.UserServerResponse.verify|verify} messages.
         * @param message UserServerResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.UserServerResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a UserServerResponse message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.UserServerResponse & user.UserServerResponse.$Shape} UserServerResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.UserServerResponse & user.UserServerResponse.$Shape;

        /**
         * Decodes a UserServerResponse message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.UserServerResponse & user.UserServerResponse.$Shape} UserServerResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.UserServerResponse & user.UserServerResponse.$Shape;

        /**
         * Verifies a UserServerResponse message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a UserServerResponse message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns UserServerResponse
         */
        static fromObject(object: { [k: string]: any }): user.UserServerResponse;

        /**
         * Creates a plain object from a UserServerResponse message. Also converts values to other types if specified.
         * @param message UserServerResponse
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.UserServerResponse, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this UserServerResponse to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for UserServerResponse
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace UserServerResponse {

        /** Properties of a UserServerResponse. */
        interface $Properties {

            /** UserServerResponse serverTimestamp */
            serverTimestamp?: (number|null);

            /** UserServerResponse errorCode */
            errorCode?: (user.ServerErrorCode.$Properties|null);

            /** UserServerResponse connectResponse */
            connectResponse?: (user.ConnectResponse.$Properties|null);

            /** UserServerResponse disconnectResponse */
            disconnectResponse?: (user.DisconnectResponse.$Properties|null);

            /** UserServerResponse signInResponse */
            signInResponse?: (user.SignInResponse.$Properties|null);

            /** UserServerResponse signOutResponse */
            signOutResponse?: (user.SignOutResponse.$Properties|null);

            /** UserServerResponse pingResponse */
            pingResponse?: (user.PingResponse.$Properties|null);

            /** UserServerResponse userDetailResponse */
            userDetailResponse?: (user.UserDetailResponse.$Properties|null);

            /** UserServerResponse exchangeRewardResponse */
            exchangeRewardResponse?: (user.ExchangeRewardResponse.$Properties|null);

            /** UserServerResponse buyResourceResponse */
            buyResourceResponse?: (user.BuyResourceResponse.$Properties|null);

            /** UserServerResponse response */
            response?: ("connectResponse"|"disconnectResponse"|"signInResponse"|"signOutResponse"|"pingResponse"|"userDetailResponse"|"exchangeRewardResponse"|"buyResourceResponse");

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Narrowed shape of a UserServerResponse. */
        type $Shape = {
          serverTimestamp?: number|null;
          errorCode?: user.ServerErrorCode.$Shape|null;
          connectResponse?: user.ConnectResponse.$Shape|null;
          disconnectResponse?: user.DisconnectResponse.$Shape|null;
          signInResponse?: user.SignInResponse.$Shape|null;
          signOutResponse?: user.SignOutResponse.$Shape|null;
          pingResponse?: user.PingResponse.$Shape|null;
          userDetailResponse?: user.UserDetailResponse.$Shape|null;
          exchangeRewardResponse?: user.ExchangeRewardResponse.$Shape|null;
          buyResourceResponse?: user.BuyResourceResponse.$Shape|null;
          $unknowns?: Uint8Array[];
        } & (
          ({ response?: undefined; connectResponse?: null; disconnectResponse?: null; signInResponse?: null; signOutResponse?: null; pingResponse?: null; userDetailResponse?: null; exchangeRewardResponse?: null; buyResourceResponse?: null }|{ response?: "connectResponse"; connectResponse: user.ConnectResponse.$Shape; disconnectResponse?: null; signInResponse?: null; signOutResponse?: null; pingResponse?: null; userDetailResponse?: null; exchangeRewardResponse?: null; buyResourceResponse?: null }|{ response?: "disconnectResponse"; connectResponse?: null; disconnectResponse: user.DisconnectResponse.$Shape; signInResponse?: null; signOutResponse?: null; pingResponse?: null; userDetailResponse?: null; exchangeRewardResponse?: null; buyResourceResponse?: null }|{ response?: "signInResponse"; connectResponse?: null; disconnectResponse?: null; signInResponse: user.SignInResponse.$Shape; signOutResponse?: null; pingResponse?: null; userDetailResponse?: null; exchangeRewardResponse?: null; buyResourceResponse?: null }|{ response?: "signOutResponse"; connectResponse?: null; disconnectResponse?: null; signInResponse?: null; signOutResponse: user.SignOutResponse.$Shape; pingResponse?: null; userDetailResponse?: null; exchangeRewardResponse?: null; buyResourceResponse?: null }|{ response?: "pingResponse"; connectResponse?: null; disconnectResponse?: null; signInResponse?: null; signOutResponse?: null; pingResponse: user.PingResponse.$Shape; userDetailResponse?: null; exchangeRewardResponse?: null; buyResourceResponse?: null }|{ response?: "userDetailResponse"; connectResponse?: null; disconnectResponse?: null; signInResponse?: null; signOutResponse?: null; pingResponse?: null; userDetailResponse: user.UserDetailResponse.$Shape; exchangeRewardResponse?: null; buyResourceResponse?: null }|{ response?: "exchangeRewardResponse"; connectResponse?: null; disconnectResponse?: null; signInResponse?: null; signOutResponse?: null; pingResponse?: null; userDetailResponse?: null; exchangeRewardResponse: user.ExchangeRewardResponse.$Shape; buyResourceResponse?: null }|{ response?: "buyResourceResponse"; connectResponse?: null; disconnectResponse?: null; signInResponse?: null; signOutResponse?: null; pingResponse?: null; userDetailResponse?: null; exchangeRewardResponse?: null; buyResourceResponse: user.BuyResourceResponse.$Shape })
        );
    }

    /**
     * Properties of a ServerErrorCode.
     * @deprecated Use user.ServerErrorCode.$Properties instead.
     */
    interface IServerErrorCode extends user.ServerErrorCode.$Properties {
    }

    /** Represents a ServerErrorCode. */
    class ServerErrorCode {

        /**
         * Constructs a new ServerErrorCode.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.ServerErrorCode.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** ServerErrorCode code. */
        code: number;

        /**
         * Creates a new ServerErrorCode instance using the specified properties.
         * @param [properties] Properties to set
         * @returns ServerErrorCode instance
         */
        static create(properties: user.ServerErrorCode.$Shape): user.ServerErrorCode & user.ServerErrorCode.$Shape;
        static create(properties?: user.ServerErrorCode.$Properties): user.ServerErrorCode;

        /**
         * Encodes the specified ServerErrorCode message. Does not implicitly {@link user.ServerErrorCode.verify|verify} messages.
         * @param message ServerErrorCode message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.ServerErrorCode.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified ServerErrorCode message, length delimited. Does not implicitly {@link user.ServerErrorCode.verify|verify} messages.
         * @param message ServerErrorCode message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.ServerErrorCode.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a ServerErrorCode message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.ServerErrorCode & user.ServerErrorCode.$Shape} ServerErrorCode
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.ServerErrorCode & user.ServerErrorCode.$Shape;

        /**
         * Decodes a ServerErrorCode message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.ServerErrorCode & user.ServerErrorCode.$Shape} ServerErrorCode
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.ServerErrorCode & user.ServerErrorCode.$Shape;

        /**
         * Verifies a ServerErrorCode message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a ServerErrorCode message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns ServerErrorCode
         */
        static fromObject(object: { [k: string]: any }): user.ServerErrorCode;

        /**
         * Creates a plain object from a ServerErrorCode message. Also converts values to other types if specified.
         * @param message ServerErrorCode
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.ServerErrorCode, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this ServerErrorCode to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for ServerErrorCode
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace ServerErrorCode {

        /** Properties of a ServerErrorCode. */
        interface $Properties {

            /** ServerErrorCode code */
            code?: (number|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a ServerErrorCode. */
        type $Shape = user.ServerErrorCode.$Properties;
    }

    /**
     * Properties of a ConnectRequest.
     * @deprecated Use user.ConnectRequest.$Properties instead.
     */
    interface IConnectRequest extends user.ConnectRequest.$Properties {
    }

    /** Represents a ConnectRequest. */
    class ConnectRequest {

        /**
         * Constructs a new ConnectRequest.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.ConnectRequest.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** ConnectRequest clientVersion. */
        clientVersion: string;

        /** ConnectRequest deviceName. */
        deviceName: string;

        /** ConnectRequest packageType. */
        packageType: common.PackageType.Enum;

        /**
         * Creates a new ConnectRequest instance using the specified properties.
         * @param [properties] Properties to set
         * @returns ConnectRequest instance
         */
        static create(properties: user.ConnectRequest.$Shape): user.ConnectRequest & user.ConnectRequest.$Shape;
        static create(properties?: user.ConnectRequest.$Properties): user.ConnectRequest;

        /**
         * Encodes the specified ConnectRequest message. Does not implicitly {@link user.ConnectRequest.verify|verify} messages.
         * @param message ConnectRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.ConnectRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified ConnectRequest message, length delimited. Does not implicitly {@link user.ConnectRequest.verify|verify} messages.
         * @param message ConnectRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.ConnectRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a ConnectRequest message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.ConnectRequest & user.ConnectRequest.$Shape} ConnectRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.ConnectRequest & user.ConnectRequest.$Shape;

        /**
         * Decodes a ConnectRequest message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.ConnectRequest & user.ConnectRequest.$Shape} ConnectRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.ConnectRequest & user.ConnectRequest.$Shape;

        /**
         * Verifies a ConnectRequest message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a ConnectRequest message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns ConnectRequest
         */
        static fromObject(object: { [k: string]: any }): user.ConnectRequest;

        /**
         * Creates a plain object from a ConnectRequest message. Also converts values to other types if specified.
         * @param message ConnectRequest
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.ConnectRequest, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this ConnectRequest to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for ConnectRequest
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace ConnectRequest {

        /** Properties of a ConnectRequest. */
        interface $Properties {

            /** ConnectRequest clientVersion */
            clientVersion?: (string|null);

            /** ConnectRequest deviceName */
            deviceName?: (string|null);

            /** ConnectRequest packageType */
            packageType?: (common.PackageType.Enum|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a ConnectRequest. */
        type $Shape = user.ConnectRequest.$Properties;
    }

    /**
     * Properties of a ConnectResponse.
     * @deprecated Use user.ConnectResponse.$Properties instead.
     */
    interface IConnectResponse extends user.ConnectResponse.$Properties {
    }

    /** Represents a ConnectResponse. */
    class ConnectResponse {

        /**
         * Constructs a new ConnectResponse.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.ConnectResponse.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** ConnectResponse clientId. */
        clientId: string;

        /**
         * Creates a new ConnectResponse instance using the specified properties.
         * @param [properties] Properties to set
         * @returns ConnectResponse instance
         */
        static create(properties: user.ConnectResponse.$Shape): user.ConnectResponse & user.ConnectResponse.$Shape;
        static create(properties?: user.ConnectResponse.$Properties): user.ConnectResponse;

        /**
         * Encodes the specified ConnectResponse message. Does not implicitly {@link user.ConnectResponse.verify|verify} messages.
         * @param message ConnectResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.ConnectResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified ConnectResponse message, length delimited. Does not implicitly {@link user.ConnectResponse.verify|verify} messages.
         * @param message ConnectResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.ConnectResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a ConnectResponse message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.ConnectResponse & user.ConnectResponse.$Shape} ConnectResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.ConnectResponse & user.ConnectResponse.$Shape;

        /**
         * Decodes a ConnectResponse message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.ConnectResponse & user.ConnectResponse.$Shape} ConnectResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.ConnectResponse & user.ConnectResponse.$Shape;

        /**
         * Verifies a ConnectResponse message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a ConnectResponse message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns ConnectResponse
         */
        static fromObject(object: { [k: string]: any }): user.ConnectResponse;

        /**
         * Creates a plain object from a ConnectResponse message. Also converts values to other types if specified.
         * @param message ConnectResponse
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.ConnectResponse, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this ConnectResponse to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for ConnectResponse
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace ConnectResponse {

        /** Properties of a ConnectResponse. */
        interface $Properties {

            /** ConnectResponse clientId */
            clientId?: (string|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a ConnectResponse. */
        type $Shape = user.ConnectResponse.$Properties;
    }

    /**
     * Properties of a DisconnectRequest.
     * @deprecated Use user.DisconnectRequest.$Properties instead.
     */
    interface IDisconnectRequest extends user.DisconnectRequest.$Properties {
    }

    /** Represents a DisconnectRequest. */
    class DisconnectRequest {

        /**
         * Constructs a new DisconnectRequest.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.DisconnectRequest.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /**
         * Creates a new DisconnectRequest instance using the specified properties.
         * @param [properties] Properties to set
         * @returns DisconnectRequest instance
         */
        static create(properties: user.DisconnectRequest.$Shape): user.DisconnectRequest & user.DisconnectRequest.$Shape;
        static create(properties?: user.DisconnectRequest.$Properties): user.DisconnectRequest;

        /**
         * Encodes the specified DisconnectRequest message. Does not implicitly {@link user.DisconnectRequest.verify|verify} messages.
         * @param message DisconnectRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.DisconnectRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified DisconnectRequest message, length delimited. Does not implicitly {@link user.DisconnectRequest.verify|verify} messages.
         * @param message DisconnectRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.DisconnectRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a DisconnectRequest message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.DisconnectRequest & user.DisconnectRequest.$Shape} DisconnectRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.DisconnectRequest & user.DisconnectRequest.$Shape;

        /**
         * Decodes a DisconnectRequest message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.DisconnectRequest & user.DisconnectRequest.$Shape} DisconnectRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.DisconnectRequest & user.DisconnectRequest.$Shape;

        /**
         * Verifies a DisconnectRequest message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a DisconnectRequest message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns DisconnectRequest
         */
        static fromObject(object: { [k: string]: any }): user.DisconnectRequest;

        /**
         * Creates a plain object from a DisconnectRequest message. Also converts values to other types if specified.
         * @param message DisconnectRequest
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.DisconnectRequest, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this DisconnectRequest to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for DisconnectRequest
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace DisconnectRequest {

        /** Properties of a DisconnectRequest. */
        interface $Properties {

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a DisconnectRequest. */
        type $Shape = user.DisconnectRequest.$Properties;
    }

    /**
     * Properties of a DisconnectResponse.
     * @deprecated Use user.DisconnectResponse.$Properties instead.
     */
    interface IDisconnectResponse extends user.DisconnectResponse.$Properties {
    }

    /** Represents a DisconnectResponse. */
    class DisconnectResponse {

        /**
         * Constructs a new DisconnectResponse.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.DisconnectResponse.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /**
         * Creates a new DisconnectResponse instance using the specified properties.
         * @param [properties] Properties to set
         * @returns DisconnectResponse instance
         */
        static create(properties: user.DisconnectResponse.$Shape): user.DisconnectResponse & user.DisconnectResponse.$Shape;
        static create(properties?: user.DisconnectResponse.$Properties): user.DisconnectResponse;

        /**
         * Encodes the specified DisconnectResponse message. Does not implicitly {@link user.DisconnectResponse.verify|verify} messages.
         * @param message DisconnectResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.DisconnectResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified DisconnectResponse message, length delimited. Does not implicitly {@link user.DisconnectResponse.verify|verify} messages.
         * @param message DisconnectResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.DisconnectResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a DisconnectResponse message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.DisconnectResponse & user.DisconnectResponse.$Shape} DisconnectResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.DisconnectResponse & user.DisconnectResponse.$Shape;

        /**
         * Decodes a DisconnectResponse message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.DisconnectResponse & user.DisconnectResponse.$Shape} DisconnectResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.DisconnectResponse & user.DisconnectResponse.$Shape;

        /**
         * Verifies a DisconnectResponse message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a DisconnectResponse message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns DisconnectResponse
         */
        static fromObject(object: { [k: string]: any }): user.DisconnectResponse;

        /**
         * Creates a plain object from a DisconnectResponse message. Also converts values to other types if specified.
         * @param message DisconnectResponse
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.DisconnectResponse, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this DisconnectResponse to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for DisconnectResponse
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace DisconnectResponse {

        /** Properties of a DisconnectResponse. */
        interface $Properties {

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a DisconnectResponse. */
        type $Shape = user.DisconnectResponse.$Properties;
    }

    /**
     * Properties of a SignInRequest.
     * @deprecated Use user.SignInRequest.$Properties instead.
     */
    interface ISignInRequest extends user.SignInRequest.$Properties {
    }

    /** Represents a SignInRequest. */
    class SignInRequest {

        /**
         * Constructs a new SignInRequest.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.SignInRequest.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** SignInRequest signInId. */
        signInId: string;

        /**
         * Creates a new SignInRequest instance using the specified properties.
         * @param [properties] Properties to set
         * @returns SignInRequest instance
         */
        static create(properties: user.SignInRequest.$Shape): user.SignInRequest & user.SignInRequest.$Shape;
        static create(properties?: user.SignInRequest.$Properties): user.SignInRequest;

        /**
         * Encodes the specified SignInRequest message. Does not implicitly {@link user.SignInRequest.verify|verify} messages.
         * @param message SignInRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.SignInRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified SignInRequest message, length delimited. Does not implicitly {@link user.SignInRequest.verify|verify} messages.
         * @param message SignInRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.SignInRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a SignInRequest message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.SignInRequest & user.SignInRequest.$Shape} SignInRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.SignInRequest & user.SignInRequest.$Shape;

        /**
         * Decodes a SignInRequest message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.SignInRequest & user.SignInRequest.$Shape} SignInRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.SignInRequest & user.SignInRequest.$Shape;

        /**
         * Verifies a SignInRequest message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a SignInRequest message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns SignInRequest
         */
        static fromObject(object: { [k: string]: any }): user.SignInRequest;

        /**
         * Creates a plain object from a SignInRequest message. Also converts values to other types if specified.
         * @param message SignInRequest
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.SignInRequest, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this SignInRequest to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for SignInRequest
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace SignInRequest {

        /** Properties of a SignInRequest. */
        interface $Properties {

            /** SignInRequest signInId */
            signInId?: (string|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a SignInRequest. */
        type $Shape = user.SignInRequest.$Properties;
    }

    /**
     * Properties of a SignInResponse.
     * @deprecated Use user.SignInResponse.$Properties instead.
     */
    interface ISignInResponse extends user.SignInResponse.$Properties {
    }

    /** Represents a SignInResponse. */
    class SignInResponse {

        /**
         * Constructs a new SignInResponse.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.SignInResponse.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** SignInResponse userId. */
        userId: string;

        /** SignInResponse signInId. */
        signInId: string;

        /** SignInResponse coinInfo. */
        coinInfo?: (user.CoinInfo.$Properties|null);

        /** SignInResponse rewardInfo. */
        rewardInfo?: (user.RewardInfo.$Properties|null);

        /**
         * Creates a new SignInResponse instance using the specified properties.
         * @param [properties] Properties to set
         * @returns SignInResponse instance
         */
        static create(properties: user.SignInResponse.$Shape): user.SignInResponse & user.SignInResponse.$Shape;
        static create(properties?: user.SignInResponse.$Properties): user.SignInResponse;

        /**
         * Encodes the specified SignInResponse message. Does not implicitly {@link user.SignInResponse.verify|verify} messages.
         * @param message SignInResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.SignInResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified SignInResponse message, length delimited. Does not implicitly {@link user.SignInResponse.verify|verify} messages.
         * @param message SignInResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.SignInResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a SignInResponse message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.SignInResponse & user.SignInResponse.$Shape} SignInResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.SignInResponse & user.SignInResponse.$Shape;

        /**
         * Decodes a SignInResponse message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.SignInResponse & user.SignInResponse.$Shape} SignInResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.SignInResponse & user.SignInResponse.$Shape;

        /**
         * Verifies a SignInResponse message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a SignInResponse message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns SignInResponse
         */
        static fromObject(object: { [k: string]: any }): user.SignInResponse;

        /**
         * Creates a plain object from a SignInResponse message. Also converts values to other types if specified.
         * @param message SignInResponse
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.SignInResponse, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this SignInResponse to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for SignInResponse
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace SignInResponse {

        /** Properties of a SignInResponse. */
        interface $Properties {

            /** SignInResponse userId */
            userId?: (string|null);

            /** SignInResponse signInId */
            signInId?: (string|null);

            /** SignInResponse coinInfo */
            coinInfo?: (user.CoinInfo.$Properties|null);

            /** SignInResponse rewardInfo */
            rewardInfo?: (user.RewardInfo.$Properties|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a SignInResponse. */
        type $Shape = user.SignInResponse.$Properties;
    }

    /**
     * Properties of a SignOutRequest.
     * @deprecated Use user.SignOutRequest.$Properties instead.
     */
    interface ISignOutRequest extends user.SignOutRequest.$Properties {
    }

    /** Represents a SignOutRequest. */
    class SignOutRequest {

        /**
         * Constructs a new SignOutRequest.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.SignOutRequest.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /**
         * Creates a new SignOutRequest instance using the specified properties.
         * @param [properties] Properties to set
         * @returns SignOutRequest instance
         */
        static create(properties: user.SignOutRequest.$Shape): user.SignOutRequest & user.SignOutRequest.$Shape;
        static create(properties?: user.SignOutRequest.$Properties): user.SignOutRequest;

        /**
         * Encodes the specified SignOutRequest message. Does not implicitly {@link user.SignOutRequest.verify|verify} messages.
         * @param message SignOutRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.SignOutRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified SignOutRequest message, length delimited. Does not implicitly {@link user.SignOutRequest.verify|verify} messages.
         * @param message SignOutRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.SignOutRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a SignOutRequest message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.SignOutRequest & user.SignOutRequest.$Shape} SignOutRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.SignOutRequest & user.SignOutRequest.$Shape;

        /**
         * Decodes a SignOutRequest message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.SignOutRequest & user.SignOutRequest.$Shape} SignOutRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.SignOutRequest & user.SignOutRequest.$Shape;

        /**
         * Verifies a SignOutRequest message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a SignOutRequest message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns SignOutRequest
         */
        static fromObject(object: { [k: string]: any }): user.SignOutRequest;

        /**
         * Creates a plain object from a SignOutRequest message. Also converts values to other types if specified.
         * @param message SignOutRequest
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.SignOutRequest, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this SignOutRequest to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for SignOutRequest
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace SignOutRequest {

        /** Properties of a SignOutRequest. */
        interface $Properties {

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a SignOutRequest. */
        type $Shape = user.SignOutRequest.$Properties;
    }

    /**
     * Properties of a SignOutResponse.
     * @deprecated Use user.SignOutResponse.$Properties instead.
     */
    interface ISignOutResponse extends user.SignOutResponse.$Properties {
    }

    /** Represents a SignOutResponse. */
    class SignOutResponse {

        /**
         * Constructs a new SignOutResponse.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.SignOutResponse.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /**
         * Creates a new SignOutResponse instance using the specified properties.
         * @param [properties] Properties to set
         * @returns SignOutResponse instance
         */
        static create(properties: user.SignOutResponse.$Shape): user.SignOutResponse & user.SignOutResponse.$Shape;
        static create(properties?: user.SignOutResponse.$Properties): user.SignOutResponse;

        /**
         * Encodes the specified SignOutResponse message. Does not implicitly {@link user.SignOutResponse.verify|verify} messages.
         * @param message SignOutResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.SignOutResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified SignOutResponse message, length delimited. Does not implicitly {@link user.SignOutResponse.verify|verify} messages.
         * @param message SignOutResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.SignOutResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a SignOutResponse message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.SignOutResponse & user.SignOutResponse.$Shape} SignOutResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.SignOutResponse & user.SignOutResponse.$Shape;

        /**
         * Decodes a SignOutResponse message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.SignOutResponse & user.SignOutResponse.$Shape} SignOutResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.SignOutResponse & user.SignOutResponse.$Shape;

        /**
         * Verifies a SignOutResponse message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a SignOutResponse message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns SignOutResponse
         */
        static fromObject(object: { [k: string]: any }): user.SignOutResponse;

        /**
         * Creates a plain object from a SignOutResponse message. Also converts values to other types if specified.
         * @param message SignOutResponse
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.SignOutResponse, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this SignOutResponse to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for SignOutResponse
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace SignOutResponse {

        /** Properties of a SignOutResponse. */
        interface $Properties {

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a SignOutResponse. */
        type $Shape = user.SignOutResponse.$Properties;
    }

    /**
     * Properties of a PingRequest.
     * @deprecated Use user.PingRequest.$Properties instead.
     */
    interface IPingRequest extends user.PingRequest.$Properties {
    }

    /** Represents a PingRequest. */
    class PingRequest {

        /**
         * Constructs a new PingRequest.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.PingRequest.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** PingRequest needUserInfo. */
        needUserInfo: boolean;

        /**
         * Creates a new PingRequest instance using the specified properties.
         * @param [properties] Properties to set
         * @returns PingRequest instance
         */
        static create(properties: user.PingRequest.$Shape): user.PingRequest & user.PingRequest.$Shape;
        static create(properties?: user.PingRequest.$Properties): user.PingRequest;

        /**
         * Encodes the specified PingRequest message. Does not implicitly {@link user.PingRequest.verify|verify} messages.
         * @param message PingRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.PingRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified PingRequest message, length delimited. Does not implicitly {@link user.PingRequest.verify|verify} messages.
         * @param message PingRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.PingRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a PingRequest message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.PingRequest & user.PingRequest.$Shape} PingRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.PingRequest & user.PingRequest.$Shape;

        /**
         * Decodes a PingRequest message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.PingRequest & user.PingRequest.$Shape} PingRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.PingRequest & user.PingRequest.$Shape;

        /**
         * Verifies a PingRequest message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a PingRequest message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns PingRequest
         */
        static fromObject(object: { [k: string]: any }): user.PingRequest;

        /**
         * Creates a plain object from a PingRequest message. Also converts values to other types if specified.
         * @param message PingRequest
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.PingRequest, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this PingRequest to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for PingRequest
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace PingRequest {

        /** Properties of a PingRequest. */
        interface $Properties {

            /** PingRequest needUserInfo */
            needUserInfo?: (boolean|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a PingRequest. */
        type $Shape = user.PingRequest.$Properties;
    }

    /**
     * Properties of a PingResponse.
     * @deprecated Use user.PingResponse.$Properties instead.
     */
    interface IPingResponse extends user.PingResponse.$Properties {
    }

    /** Represents a PingResponse. */
    class PingResponse {

        /**
         * Constructs a new PingResponse.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.PingResponse.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** PingResponse coinInfo. */
        coinInfo?: (user.CoinInfo.$Properties|null);

        /**
         * Creates a new PingResponse instance using the specified properties.
         * @param [properties] Properties to set
         * @returns PingResponse instance
         */
        static create(properties: user.PingResponse.$Shape): user.PingResponse & user.PingResponse.$Shape;
        static create(properties?: user.PingResponse.$Properties): user.PingResponse;

        /**
         * Encodes the specified PingResponse message. Does not implicitly {@link user.PingResponse.verify|verify} messages.
         * @param message PingResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.PingResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified PingResponse message, length delimited. Does not implicitly {@link user.PingResponse.verify|verify} messages.
         * @param message PingResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.PingResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a PingResponse message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.PingResponse & user.PingResponse.$Shape} PingResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.PingResponse & user.PingResponse.$Shape;

        /**
         * Decodes a PingResponse message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.PingResponse & user.PingResponse.$Shape} PingResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.PingResponse & user.PingResponse.$Shape;

        /**
         * Verifies a PingResponse message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a PingResponse message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns PingResponse
         */
        static fromObject(object: { [k: string]: any }): user.PingResponse;

        /**
         * Creates a plain object from a PingResponse message. Also converts values to other types if specified.
         * @param message PingResponse
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.PingResponse, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this PingResponse to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for PingResponse
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace PingResponse {

        /** Properties of a PingResponse. */
        interface $Properties {

            /** PingResponse coinInfo */
            coinInfo?: (user.CoinInfo.$Properties|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a PingResponse. */
        type $Shape = user.PingResponse.$Properties;
    }

    /**
     * Properties of a UserDetailRequest.
     * @deprecated Use user.UserDetailRequest.$Properties instead.
     */
    interface IUserDetailRequest extends user.UserDetailRequest.$Properties {
    }

    /** Represents a UserDetailRequest. */
    class UserDetailRequest {

        /**
         * Constructs a new UserDetailRequest.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.UserDetailRequest.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /**
         * Creates a new UserDetailRequest instance using the specified properties.
         * @param [properties] Properties to set
         * @returns UserDetailRequest instance
         */
        static create(properties: user.UserDetailRequest.$Shape): user.UserDetailRequest & user.UserDetailRequest.$Shape;
        static create(properties?: user.UserDetailRequest.$Properties): user.UserDetailRequest;

        /**
         * Encodes the specified UserDetailRequest message. Does not implicitly {@link user.UserDetailRequest.verify|verify} messages.
         * @param message UserDetailRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.UserDetailRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified UserDetailRequest message, length delimited. Does not implicitly {@link user.UserDetailRequest.verify|verify} messages.
         * @param message UserDetailRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.UserDetailRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a UserDetailRequest message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.UserDetailRequest & user.UserDetailRequest.$Shape} UserDetailRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.UserDetailRequest & user.UserDetailRequest.$Shape;

        /**
         * Decodes a UserDetailRequest message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.UserDetailRequest & user.UserDetailRequest.$Shape} UserDetailRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.UserDetailRequest & user.UserDetailRequest.$Shape;

        /**
         * Verifies a UserDetailRequest message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a UserDetailRequest message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns UserDetailRequest
         */
        static fromObject(object: { [k: string]: any }): user.UserDetailRequest;

        /**
         * Creates a plain object from a UserDetailRequest message. Also converts values to other types if specified.
         * @param message UserDetailRequest
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.UserDetailRequest, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this UserDetailRequest to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for UserDetailRequest
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace UserDetailRequest {

        /** Properties of a UserDetailRequest. */
        interface $Properties {

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a UserDetailRequest. */
        type $Shape = user.UserDetailRequest.$Properties;
    }

    /**
     * Properties of a UserDetailResponse.
     * @deprecated Use user.UserDetailResponse.$Properties instead.
     */
    interface IUserDetailResponse extends user.UserDetailResponse.$Properties {
    }

    /** Represents a UserDetailResponse. */
    class UserDetailResponse {

        /**
         * Constructs a new UserDetailResponse.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.UserDetailResponse.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** UserDetailResponse coinInfo. */
        coinInfo?: (user.CoinInfo.$Properties|null);

        /** UserDetailResponse rewardInfo. */
        rewardInfo?: (user.RewardInfo.$Properties|null);

        /**
         * Creates a new UserDetailResponse instance using the specified properties.
         * @param [properties] Properties to set
         * @returns UserDetailResponse instance
         */
        static create(properties: user.UserDetailResponse.$Shape): user.UserDetailResponse & user.UserDetailResponse.$Shape;
        static create(properties?: user.UserDetailResponse.$Properties): user.UserDetailResponse;

        /**
         * Encodes the specified UserDetailResponse message. Does not implicitly {@link user.UserDetailResponse.verify|verify} messages.
         * @param message UserDetailResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.UserDetailResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified UserDetailResponse message, length delimited. Does not implicitly {@link user.UserDetailResponse.verify|verify} messages.
         * @param message UserDetailResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.UserDetailResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a UserDetailResponse message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.UserDetailResponse & user.UserDetailResponse.$Shape} UserDetailResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.UserDetailResponse & user.UserDetailResponse.$Shape;

        /**
         * Decodes a UserDetailResponse message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.UserDetailResponse & user.UserDetailResponse.$Shape} UserDetailResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.UserDetailResponse & user.UserDetailResponse.$Shape;

        /**
         * Verifies a UserDetailResponse message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a UserDetailResponse message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns UserDetailResponse
         */
        static fromObject(object: { [k: string]: any }): user.UserDetailResponse;

        /**
         * Creates a plain object from a UserDetailResponse message. Also converts values to other types if specified.
         * @param message UserDetailResponse
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.UserDetailResponse, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this UserDetailResponse to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for UserDetailResponse
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace UserDetailResponse {

        /** Properties of a UserDetailResponse. */
        interface $Properties {

            /** UserDetailResponse coinInfo */
            coinInfo?: (user.CoinInfo.$Properties|null);

            /** UserDetailResponse rewardInfo */
            rewardInfo?: (user.RewardInfo.$Properties|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a UserDetailResponse. */
        type $Shape = user.UserDetailResponse.$Properties;
    }

    /**
     * Properties of a CoinInfo.
     * @deprecated Use user.CoinInfo.$Properties instead.
     */
    interface ICoinInfo extends user.CoinInfo.$Properties {
    }

    /** Represents a CoinInfo. */
    class CoinInfo {

        /**
         * Constructs a new CoinInfo.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.CoinInfo.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** CoinInfo coin. */
        coin: number;

        /**
         * Creates a new CoinInfo instance using the specified properties.
         * @param [properties] Properties to set
         * @returns CoinInfo instance
         */
        static create(properties: user.CoinInfo.$Shape): user.CoinInfo & user.CoinInfo.$Shape;
        static create(properties?: user.CoinInfo.$Properties): user.CoinInfo;

        /**
         * Encodes the specified CoinInfo message. Does not implicitly {@link user.CoinInfo.verify|verify} messages.
         * @param message CoinInfo message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.CoinInfo.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified CoinInfo message, length delimited. Does not implicitly {@link user.CoinInfo.verify|verify} messages.
         * @param message CoinInfo message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.CoinInfo.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a CoinInfo message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.CoinInfo & user.CoinInfo.$Shape} CoinInfo
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.CoinInfo & user.CoinInfo.$Shape;

        /**
         * Decodes a CoinInfo message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.CoinInfo & user.CoinInfo.$Shape} CoinInfo
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.CoinInfo & user.CoinInfo.$Shape;

        /**
         * Verifies a CoinInfo message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a CoinInfo message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns CoinInfo
         */
        static fromObject(object: { [k: string]: any }): user.CoinInfo;

        /**
         * Creates a plain object from a CoinInfo message. Also converts values to other types if specified.
         * @param message CoinInfo
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.CoinInfo, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this CoinInfo to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for CoinInfo
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace CoinInfo {

        /** Properties of a CoinInfo. */
        interface $Properties {

            /** CoinInfo coin */
            coin?: (number|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a CoinInfo. */
        type $Shape = user.CoinInfo.$Properties;
    }

    /**
     * Properties of a RewardInfo.
     * @deprecated Use user.RewardInfo.$Properties instead.
     */
    interface IRewardInfo extends user.RewardInfo.$Properties {
    }

    /** Represents a RewardInfo. */
    class RewardInfo {

        /**
         * Constructs a new RewardInfo.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.RewardInfo.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** RewardInfo invitationCode. */
        invitationCode: string;

        /** RewardInfo invitedCount. */
        invitedCount: number;

        /** RewardInfo hasBoundInvitationCode. */
        hasBoundInvitationCode: boolean;

        /**
         * Creates a new RewardInfo instance using the specified properties.
         * @param [properties] Properties to set
         * @returns RewardInfo instance
         */
        static create(properties: user.RewardInfo.$Shape): user.RewardInfo & user.RewardInfo.$Shape;
        static create(properties?: user.RewardInfo.$Properties): user.RewardInfo;

        /**
         * Encodes the specified RewardInfo message. Does not implicitly {@link user.RewardInfo.verify|verify} messages.
         * @param message RewardInfo message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.RewardInfo.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified RewardInfo message, length delimited. Does not implicitly {@link user.RewardInfo.verify|verify} messages.
         * @param message RewardInfo message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.RewardInfo.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a RewardInfo message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.RewardInfo & user.RewardInfo.$Shape} RewardInfo
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.RewardInfo & user.RewardInfo.$Shape;

        /**
         * Decodes a RewardInfo message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.RewardInfo & user.RewardInfo.$Shape} RewardInfo
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.RewardInfo & user.RewardInfo.$Shape;

        /**
         * Verifies a RewardInfo message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a RewardInfo message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns RewardInfo
         */
        static fromObject(object: { [k: string]: any }): user.RewardInfo;

        /**
         * Creates a plain object from a RewardInfo message. Also converts values to other types if specified.
         * @param message RewardInfo
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.RewardInfo, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this RewardInfo to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for RewardInfo
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace RewardInfo {

        /** Properties of a RewardInfo. */
        interface $Properties {

            /** RewardInfo invitationCode */
            invitationCode?: (string|null);

            /** RewardInfo invitedCount */
            invitedCount?: (number|null);

            /** RewardInfo hasBoundInvitationCode */
            hasBoundInvitationCode?: (boolean|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a RewardInfo. */
        type $Shape = user.RewardInfo.$Properties;
    }

    /**
     * Properties of a RewardEntity.
     * @deprecated Use user.RewardEntity.$Properties instead.
     */
    interface IRewardEntity extends user.RewardEntity.$Properties {
    }

    /** Represents a RewardEntity. */
    class RewardEntity {

        /**
         * Constructs a new RewardEntity.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.RewardEntity.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** RewardEntity coin. */
        coin: number;

        /** RewardEntity voucher. */
        voucher: number;

        /**
         * Creates a new RewardEntity instance using the specified properties.
         * @param [properties] Properties to set
         * @returns RewardEntity instance
         */
        static create(properties: user.RewardEntity.$Shape): user.RewardEntity & user.RewardEntity.$Shape;
        static create(properties?: user.RewardEntity.$Properties): user.RewardEntity;

        /**
         * Encodes the specified RewardEntity message. Does not implicitly {@link user.RewardEntity.verify|verify} messages.
         * @param message RewardEntity message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.RewardEntity.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified RewardEntity message, length delimited. Does not implicitly {@link user.RewardEntity.verify|verify} messages.
         * @param message RewardEntity message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.RewardEntity.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a RewardEntity message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.RewardEntity & user.RewardEntity.$Shape} RewardEntity
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.RewardEntity & user.RewardEntity.$Shape;

        /**
         * Decodes a RewardEntity message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.RewardEntity & user.RewardEntity.$Shape} RewardEntity
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.RewardEntity & user.RewardEntity.$Shape;

        /**
         * Verifies a RewardEntity message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a RewardEntity message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns RewardEntity
         */
        static fromObject(object: { [k: string]: any }): user.RewardEntity;

        /**
         * Creates a plain object from a RewardEntity message. Also converts values to other types if specified.
         * @param message RewardEntity
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.RewardEntity, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this RewardEntity to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for RewardEntity
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace RewardEntity {

        /** Properties of a RewardEntity. */
        interface $Properties {

            /** RewardEntity coin */
            coin?: (number|null);

            /** RewardEntity voucher */
            voucher?: (number|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a RewardEntity. */
        type $Shape = user.RewardEntity.$Properties;
    }

    /**
     * Properties of an ExchangeRewardRequest.
     * @deprecated Use user.ExchangeRewardRequest.$Properties instead.
     */
    interface IExchangeRewardRequest extends user.ExchangeRewardRequest.$Properties {
    }

    /** Represents an ExchangeRewardRequest. */
    class ExchangeRewardRequest {

        /**
         * Constructs a new ExchangeRewardRequest.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.ExchangeRewardRequest.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** ExchangeRewardRequest invitationCode. */
        invitationCode: string;

        /**
         * Creates a new ExchangeRewardRequest instance using the specified properties.
         * @param [properties] Properties to set
         * @returns ExchangeRewardRequest instance
         */
        static create(properties: user.ExchangeRewardRequest.$Shape): user.ExchangeRewardRequest & user.ExchangeRewardRequest.$Shape;
        static create(properties?: user.ExchangeRewardRequest.$Properties): user.ExchangeRewardRequest;

        /**
         * Encodes the specified ExchangeRewardRequest message. Does not implicitly {@link user.ExchangeRewardRequest.verify|verify} messages.
         * @param message ExchangeRewardRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.ExchangeRewardRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified ExchangeRewardRequest message, length delimited. Does not implicitly {@link user.ExchangeRewardRequest.verify|verify} messages.
         * @param message ExchangeRewardRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.ExchangeRewardRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes an ExchangeRewardRequest message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.ExchangeRewardRequest & user.ExchangeRewardRequest.$Shape} ExchangeRewardRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.ExchangeRewardRequest & user.ExchangeRewardRequest.$Shape;

        /**
         * Decodes an ExchangeRewardRequest message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.ExchangeRewardRequest & user.ExchangeRewardRequest.$Shape} ExchangeRewardRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.ExchangeRewardRequest & user.ExchangeRewardRequest.$Shape;

        /**
         * Verifies an ExchangeRewardRequest message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates an ExchangeRewardRequest message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns ExchangeRewardRequest
         */
        static fromObject(object: { [k: string]: any }): user.ExchangeRewardRequest;

        /**
         * Creates a plain object from an ExchangeRewardRequest message. Also converts values to other types if specified.
         * @param message ExchangeRewardRequest
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.ExchangeRewardRequest, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this ExchangeRewardRequest to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for ExchangeRewardRequest
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace ExchangeRewardRequest {

        /** Properties of an ExchangeRewardRequest. */
        interface $Properties {

            /** ExchangeRewardRequest invitationCode */
            invitationCode?: (string|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of an ExchangeRewardRequest. */
        type $Shape = user.ExchangeRewardRequest.$Properties;
    }

    /**
     * Properties of an ExchangeRewardResponse.
     * @deprecated Use user.ExchangeRewardResponse.$Properties instead.
     */
    interface IExchangeRewardResponse extends user.ExchangeRewardResponse.$Properties {
    }

    /** Represents an ExchangeRewardResponse. */
    class ExchangeRewardResponse {

        /**
         * Constructs a new ExchangeRewardResponse.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.ExchangeRewardResponse.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** ExchangeRewardResponse coinInfo. */
        coinInfo?: (user.CoinInfo.$Properties|null);

        /** ExchangeRewardResponse rewardInfo. */
        rewardInfo?: (user.RewardInfo.$Properties|null);

        /** ExchangeRewardResponse rewardEntities. */
        rewardEntities: user.RewardEntity.$Properties[];

        /**
         * Creates a new ExchangeRewardResponse instance using the specified properties.
         * @param [properties] Properties to set
         * @returns ExchangeRewardResponse instance
         */
        static create(properties: user.ExchangeRewardResponse.$Shape): user.ExchangeRewardResponse & user.ExchangeRewardResponse.$Shape;
        static create(properties?: user.ExchangeRewardResponse.$Properties): user.ExchangeRewardResponse;

        /**
         * Encodes the specified ExchangeRewardResponse message. Does not implicitly {@link user.ExchangeRewardResponse.verify|verify} messages.
         * @param message ExchangeRewardResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.ExchangeRewardResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified ExchangeRewardResponse message, length delimited. Does not implicitly {@link user.ExchangeRewardResponse.verify|verify} messages.
         * @param message ExchangeRewardResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.ExchangeRewardResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes an ExchangeRewardResponse message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.ExchangeRewardResponse & user.ExchangeRewardResponse.$Shape} ExchangeRewardResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.ExchangeRewardResponse & user.ExchangeRewardResponse.$Shape;

        /**
         * Decodes an ExchangeRewardResponse message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.ExchangeRewardResponse & user.ExchangeRewardResponse.$Shape} ExchangeRewardResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.ExchangeRewardResponse & user.ExchangeRewardResponse.$Shape;

        /**
         * Verifies an ExchangeRewardResponse message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates an ExchangeRewardResponse message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns ExchangeRewardResponse
         */
        static fromObject(object: { [k: string]: any }): user.ExchangeRewardResponse;

        /**
         * Creates a plain object from an ExchangeRewardResponse message. Also converts values to other types if specified.
         * @param message ExchangeRewardResponse
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.ExchangeRewardResponse, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this ExchangeRewardResponse to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for ExchangeRewardResponse
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace ExchangeRewardResponse {

        /** Properties of an ExchangeRewardResponse. */
        interface $Properties {

            /** ExchangeRewardResponse coinInfo */
            coinInfo?: (user.CoinInfo.$Properties|null);

            /** ExchangeRewardResponse rewardInfo */
            rewardInfo?: (user.RewardInfo.$Properties|null);

            /** ExchangeRewardResponse rewardEntities */
            rewardEntities?: (user.RewardEntity.$Properties[]|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of an ExchangeRewardResponse. */
        type $Shape = user.ExchangeRewardResponse.$Properties;
    }

    /**
     * Properties of an AiChatCostRequest.
     * @deprecated Use user.AiChatCostRequest.$Properties instead.
     */
    interface IAiChatCostRequest extends user.AiChatCostRequest.$Properties {
    }

    /** Represents an AiChatCostRequest. */
    class AiChatCostRequest {

        /**
         * Constructs a new AiChatCostRequest.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.AiChatCostRequest.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /**
         * Creates a new AiChatCostRequest instance using the specified properties.
         * @param [properties] Properties to set
         * @returns AiChatCostRequest instance
         */
        static create(properties: user.AiChatCostRequest.$Shape): user.AiChatCostRequest & user.AiChatCostRequest.$Shape;
        static create(properties?: user.AiChatCostRequest.$Properties): user.AiChatCostRequest;

        /**
         * Encodes the specified AiChatCostRequest message. Does not implicitly {@link user.AiChatCostRequest.verify|verify} messages.
         * @param message AiChatCostRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.AiChatCostRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified AiChatCostRequest message, length delimited. Does not implicitly {@link user.AiChatCostRequest.verify|verify} messages.
         * @param message AiChatCostRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.AiChatCostRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes an AiChatCostRequest message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.AiChatCostRequest & user.AiChatCostRequest.$Shape} AiChatCostRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.AiChatCostRequest & user.AiChatCostRequest.$Shape;

        /**
         * Decodes an AiChatCostRequest message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.AiChatCostRequest & user.AiChatCostRequest.$Shape} AiChatCostRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.AiChatCostRequest & user.AiChatCostRequest.$Shape;

        /**
         * Verifies an AiChatCostRequest message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates an AiChatCostRequest message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns AiChatCostRequest
         */
        static fromObject(object: { [k: string]: any }): user.AiChatCostRequest;

        /**
         * Creates a plain object from an AiChatCostRequest message. Also converts values to other types if specified.
         * @param message AiChatCostRequest
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.AiChatCostRequest, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this AiChatCostRequest to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for AiChatCostRequest
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace AiChatCostRequest {

        /** Properties of an AiChatCostRequest. */
        interface $Properties {

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of an AiChatCostRequest. */
        type $Shape = user.AiChatCostRequest.$Properties;
    }

    /**
     * Properties of a BuySceneRequest.
     * @deprecated Use user.BuySceneRequest.$Properties instead.
     */
    interface IBuySceneRequest extends user.BuySceneRequest.$Properties {
    }

    /** Represents a BuySceneRequest. */
    class BuySceneRequest {

        /**
         * Constructs a new BuySceneRequest.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.BuySceneRequest.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** BuySceneRequest sourceAddress. */
        sourceAddress: string;

        /** BuySceneRequest sceneAccess. */
        sceneAccess: user.SceneAccess.Enum;

        /** BuySceneRequest sceneEncryptionData. */
        sceneEncryptionData: Uint8Array;

        /**
         * Creates a new BuySceneRequest instance using the specified properties.
         * @param [properties] Properties to set
         * @returns BuySceneRequest instance
         */
        static create(properties: user.BuySceneRequest.$Shape): user.BuySceneRequest & user.BuySceneRequest.$Shape;
        static create(properties?: user.BuySceneRequest.$Properties): user.BuySceneRequest;

        /**
         * Encodes the specified BuySceneRequest message. Does not implicitly {@link user.BuySceneRequest.verify|verify} messages.
         * @param message BuySceneRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.BuySceneRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified BuySceneRequest message, length delimited. Does not implicitly {@link user.BuySceneRequest.verify|verify} messages.
         * @param message BuySceneRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.BuySceneRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a BuySceneRequest message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.BuySceneRequest & user.BuySceneRequest.$Shape} BuySceneRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.BuySceneRequest & user.BuySceneRequest.$Shape;

        /**
         * Decodes a BuySceneRequest message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.BuySceneRequest & user.BuySceneRequest.$Shape} BuySceneRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.BuySceneRequest & user.BuySceneRequest.$Shape;

        /**
         * Verifies a BuySceneRequest message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a BuySceneRequest message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns BuySceneRequest
         */
        static fromObject(object: { [k: string]: any }): user.BuySceneRequest;

        /**
         * Creates a plain object from a BuySceneRequest message. Also converts values to other types if specified.
         * @param message BuySceneRequest
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.BuySceneRequest, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this BuySceneRequest to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for BuySceneRequest
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace BuySceneRequest {

        /** Properties of a BuySceneRequest. */
        interface $Properties {

            /** BuySceneRequest sourceAddress */
            sourceAddress?: (string|null);

            /** BuySceneRequest sceneAccess */
            sceneAccess?: (user.SceneAccess.Enum|null);

            /** BuySceneRequest sceneEncryptionData */
            sceneEncryptionData?: (Uint8Array|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a BuySceneRequest. */
        type $Shape = user.BuySceneRequest.$Properties;
    }

    /**
     * Properties of a BuyAttachmentRequest.
     * @deprecated Use user.BuyAttachmentRequest.$Properties instead.
     */
    interface IBuyAttachmentRequest extends user.BuyAttachmentRequest.$Properties {
    }

    /** Represents a BuyAttachmentRequest. */
    class BuyAttachmentRequest {

        /**
         * Constructs a new BuyAttachmentRequest.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.BuyAttachmentRequest.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** BuyAttachmentRequest sourceAddress. */
        sourceAddress: string;

        /** BuyAttachmentRequest useVoucher. */
        useVoucher: boolean;

        /** BuyAttachmentRequest attachmentEncryptionData. */
        attachmentEncryptionData: Uint8Array;

        /**
         * Creates a new BuyAttachmentRequest instance using the specified properties.
         * @param [properties] Properties to set
         * @returns BuyAttachmentRequest instance
         */
        static create(properties: user.BuyAttachmentRequest.$Shape): user.BuyAttachmentRequest & user.BuyAttachmentRequest.$Shape;
        static create(properties?: user.BuyAttachmentRequest.$Properties): user.BuyAttachmentRequest;

        /**
         * Encodes the specified BuyAttachmentRequest message. Does not implicitly {@link user.BuyAttachmentRequest.verify|verify} messages.
         * @param message BuyAttachmentRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.BuyAttachmentRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified BuyAttachmentRequest message, length delimited. Does not implicitly {@link user.BuyAttachmentRequest.verify|verify} messages.
         * @param message BuyAttachmentRequest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.BuyAttachmentRequest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a BuyAttachmentRequest message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.BuyAttachmentRequest & user.BuyAttachmentRequest.$Shape} BuyAttachmentRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.BuyAttachmentRequest & user.BuyAttachmentRequest.$Shape;

        /**
         * Decodes a BuyAttachmentRequest message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.BuyAttachmentRequest & user.BuyAttachmentRequest.$Shape} BuyAttachmentRequest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.BuyAttachmentRequest & user.BuyAttachmentRequest.$Shape;

        /**
         * Verifies a BuyAttachmentRequest message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a BuyAttachmentRequest message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns BuyAttachmentRequest
         */
        static fromObject(object: { [k: string]: any }): user.BuyAttachmentRequest;

        /**
         * Creates a plain object from a BuyAttachmentRequest message. Also converts values to other types if specified.
         * @param message BuyAttachmentRequest
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.BuyAttachmentRequest, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this BuyAttachmentRequest to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for BuyAttachmentRequest
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace BuyAttachmentRequest {

        /** Properties of a BuyAttachmentRequest. */
        interface $Properties {

            /** BuyAttachmentRequest sourceAddress */
            sourceAddress?: (string|null);

            /** BuyAttachmentRequest useVoucher */
            useVoucher?: (boolean|null);

            /** BuyAttachmentRequest attachmentEncryptionData */
            attachmentEncryptionData?: (Uint8Array|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a BuyAttachmentRequest. */
        type $Shape = user.BuyAttachmentRequest.$Properties;
    }

    /**
     * Properties of a BuyResourceResponse.
     * @deprecated Use user.BuyResourceResponse.$Properties instead.
     */
    interface IBuyResourceResponse extends user.BuyResourceResponse.$Properties {
    }

    /** Represents a BuyResourceResponse. */
    class BuyResourceResponse {

        /**
         * Constructs a new BuyResourceResponse.
         * @param [properties] Properties to set
         */
        constructor(properties?: user.BuyResourceResponse.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** BuyResourceResponse coinInfo. */
        coinInfo?: (user.CoinInfo.$Properties|null);

        /** BuyResourceResponse costCoin. */
        costCoin: number;

        /** BuyResourceResponse costVoucher. */
        costVoucher: number;

        /** BuyResourceResponse encryptionKey. */
        encryptionKey: string;

        /** BuyResourceResponse errorNotEnoughCoin. */
        errorNotEnoughCoin: boolean;

        /** BuyResourceResponse errorNotEnoughVoucher. */
        errorNotEnoughVoucher: boolean;

        /** BuyResourceResponse errorDailyLimitReached. */
        errorDailyLimitReached: boolean;

        /**
         * Creates a new BuyResourceResponse instance using the specified properties.
         * @param [properties] Properties to set
         * @returns BuyResourceResponse instance
         */
        static create(properties: user.BuyResourceResponse.$Shape): user.BuyResourceResponse & user.BuyResourceResponse.$Shape;
        static create(properties?: user.BuyResourceResponse.$Properties): user.BuyResourceResponse;

        /**
         * Encodes the specified BuyResourceResponse message. Does not implicitly {@link user.BuyResourceResponse.verify|verify} messages.
         * @param message BuyResourceResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: user.BuyResourceResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified BuyResourceResponse message, length delimited. Does not implicitly {@link user.BuyResourceResponse.verify|verify} messages.
         * @param message BuyResourceResponse message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: user.BuyResourceResponse.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a BuyResourceResponse message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {user.BuyResourceResponse & user.BuyResourceResponse.$Shape} BuyResourceResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): user.BuyResourceResponse & user.BuyResourceResponse.$Shape;

        /**
         * Decodes a BuyResourceResponse message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {user.BuyResourceResponse & user.BuyResourceResponse.$Shape} BuyResourceResponse
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): user.BuyResourceResponse & user.BuyResourceResponse.$Shape;

        /**
         * Verifies a BuyResourceResponse message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a BuyResourceResponse message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns BuyResourceResponse
         */
        static fromObject(object: { [k: string]: any }): user.BuyResourceResponse;

        /**
         * Creates a plain object from a BuyResourceResponse message. Also converts values to other types if specified.
         * @param message BuyResourceResponse
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: user.BuyResourceResponse, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this BuyResourceResponse to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for BuyResourceResponse
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace BuyResourceResponse {

        /** Properties of a BuyResourceResponse. */
        interface $Properties {

            /** BuyResourceResponse coinInfo */
            coinInfo?: (user.CoinInfo.$Properties|null);

            /** BuyResourceResponse costCoin */
            costCoin?: (number|null);

            /** BuyResourceResponse costVoucher */
            costVoucher?: (number|null);

            /** BuyResourceResponse encryptionKey */
            encryptionKey?: (string|null);

            /** BuyResourceResponse errorNotEnoughCoin */
            errorNotEnoughCoin?: (boolean|null);

            /** BuyResourceResponse errorNotEnoughVoucher */
            errorNotEnoughVoucher?: (boolean|null);

            /** BuyResourceResponse errorDailyLimitReached */
            errorDailyLimitReached?: (boolean|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a BuyResourceResponse. */
        type $Shape = user.BuyResourceResponse.$Properties;
    }

    /** Namespace SceneAccess. */
    namespace SceneAccess {

        /** Enum enum. */
        enum Enum {

            /** NONE value */
            NONE = 0,

            /** BROWSE value */
            BROWSE = 2
        }
    }
}

/** Namespace p2p. */
export namespace p2p {

    /**
     * Properties of an Operation.
     * @deprecated Use p2p.Operation.$Properties instead.
     */
    interface IOperation extends p2p.Operation.$Properties {
    }

    /** Represents an Operation. */
    class Operation {

        /**
         * Constructs a new Operation.
         * @param [properties] Properties to set
         */
        constructor(properties?: p2p.Operation.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** Operation userServer. */
        userServer?: (p2p.UserServerConfig.$Properties|null);

        /** Operation source. */
        source?: (p2p.SourceConfig.$Properties|null);

        /** Operation aiServer. */
        aiServer?: (p2p.AiServerConfig.$Properties|null);

        /**
         * Creates a new Operation instance using the specified properties.
         * @param [properties] Properties to set
         * @returns Operation instance
         */
        static create(properties: p2p.Operation.$Shape): p2p.Operation & p2p.Operation.$Shape;
        static create(properties?: p2p.Operation.$Properties): p2p.Operation;

        /**
         * Encodes the specified Operation message. Does not implicitly {@link p2p.Operation.verify|verify} messages.
         * @param message Operation message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: p2p.Operation.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified Operation message, length delimited. Does not implicitly {@link p2p.Operation.verify|verify} messages.
         * @param message Operation message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: p2p.Operation.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes an Operation message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {p2p.Operation & p2p.Operation.$Shape} Operation
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): p2p.Operation & p2p.Operation.$Shape;

        /**
         * Decodes an Operation message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {p2p.Operation & p2p.Operation.$Shape} Operation
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): p2p.Operation & p2p.Operation.$Shape;

        /**
         * Verifies an Operation message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates an Operation message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns Operation
         */
        static fromObject(object: { [k: string]: any }): p2p.Operation;

        /**
         * Creates a plain object from an Operation message. Also converts values to other types if specified.
         * @param message Operation
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: p2p.Operation, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this Operation to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for Operation
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace Operation {

        /** Properties of an Operation. */
        interface $Properties {

            /** Operation userServer */
            userServer?: (p2p.UserServerConfig.$Properties|null);

            /** Operation source */
            source?: (p2p.SourceConfig.$Properties|null);

            /** Operation aiServer */
            aiServer?: (p2p.AiServerConfig.$Properties|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of an Operation. */
        type $Shape = {
          userServer?: p2p.UserServerConfig.$Shape|null;
          source?: p2p.SourceConfig.$Shape|null;
          aiServer?: p2p.AiServerConfig.$Shape|null;
          $unknowns?: Uint8Array[];
        };
    }

    /**
     * Properties of an AiServerConfig.
     * @deprecated Use p2p.AiServerConfig.$Properties instead.
     */
    interface IAiServerConfig extends p2p.AiServerConfig.$Properties {
    }

    /** Represents an AiServerConfig. */
    class AiServerConfig {

        /**
         * Constructs a new AiServerConfig.
         * @param [properties] Properties to set
         */
        constructor(properties?: p2p.AiServerConfig.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** AiServerConfig agent. */
        agent?: (p2p.AiAgentConfig.$Properties|null);

        /** AiServerConfig perChatCoinCost. */
        perChatCoinCost: number;

        /**
         * Creates a new AiServerConfig instance using the specified properties.
         * @param [properties] Properties to set
         * @returns AiServerConfig instance
         */
        static create(properties: p2p.AiServerConfig.$Shape): p2p.AiServerConfig & p2p.AiServerConfig.$Shape;
        static create(properties?: p2p.AiServerConfig.$Properties): p2p.AiServerConfig;

        /**
         * Encodes the specified AiServerConfig message. Does not implicitly {@link p2p.AiServerConfig.verify|verify} messages.
         * @param message AiServerConfig message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: p2p.AiServerConfig.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified AiServerConfig message, length delimited. Does not implicitly {@link p2p.AiServerConfig.verify|verify} messages.
         * @param message AiServerConfig message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: p2p.AiServerConfig.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes an AiServerConfig message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {p2p.AiServerConfig & p2p.AiServerConfig.$Shape} AiServerConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): p2p.AiServerConfig & p2p.AiServerConfig.$Shape;

        /**
         * Decodes an AiServerConfig message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {p2p.AiServerConfig & p2p.AiServerConfig.$Shape} AiServerConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): p2p.AiServerConfig & p2p.AiServerConfig.$Shape;

        /**
         * Verifies an AiServerConfig message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates an AiServerConfig message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns AiServerConfig
         */
        static fromObject(object: { [k: string]: any }): p2p.AiServerConfig;

        /**
         * Creates a plain object from an AiServerConfig message. Also converts values to other types if specified.
         * @param message AiServerConfig
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: p2p.AiServerConfig, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this AiServerConfig to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for AiServerConfig
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace AiServerConfig {

        /** Properties of an AiServerConfig. */
        interface $Properties {

            /** AiServerConfig agent */
            agent?: (p2p.AiAgentConfig.$Properties|null);

            /** AiServerConfig perChatCoinCost */
            perChatCoinCost?: (number|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of an AiServerConfig. */
        type $Shape = p2p.AiServerConfig.$Properties;
    }

    /**
     * Properties of an AiAgentConfig.
     * @deprecated Use p2p.AiAgentConfig.$Properties instead.
     */
    interface IAiAgentConfig extends p2p.AiAgentConfig.$Properties {
    }

    /** Represents an AiAgentConfig. */
    class AiAgentConfig {

        /**
         * Constructs a new AiAgentConfig.
         * @param [properties] Properties to set
         */
        constructor(properties?: p2p.AiAgentConfig.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** AiAgentConfig baseUrl. */
        baseUrl: string;

        /**
         * Creates a new AiAgentConfig instance using the specified properties.
         * @param [properties] Properties to set
         * @returns AiAgentConfig instance
         */
        static create(properties: p2p.AiAgentConfig.$Shape): p2p.AiAgentConfig & p2p.AiAgentConfig.$Shape;
        static create(properties?: p2p.AiAgentConfig.$Properties): p2p.AiAgentConfig;

        /**
         * Encodes the specified AiAgentConfig message. Does not implicitly {@link p2p.AiAgentConfig.verify|verify} messages.
         * @param message AiAgentConfig message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: p2p.AiAgentConfig.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified AiAgentConfig message, length delimited. Does not implicitly {@link p2p.AiAgentConfig.verify|verify} messages.
         * @param message AiAgentConfig message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: p2p.AiAgentConfig.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes an AiAgentConfig message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {p2p.AiAgentConfig & p2p.AiAgentConfig.$Shape} AiAgentConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): p2p.AiAgentConfig & p2p.AiAgentConfig.$Shape;

        /**
         * Decodes an AiAgentConfig message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {p2p.AiAgentConfig & p2p.AiAgentConfig.$Shape} AiAgentConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): p2p.AiAgentConfig & p2p.AiAgentConfig.$Shape;

        /**
         * Verifies an AiAgentConfig message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates an AiAgentConfig message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns AiAgentConfig
         */
        static fromObject(object: { [k: string]: any }): p2p.AiAgentConfig;

        /**
         * Creates a plain object from an AiAgentConfig message. Also converts values to other types if specified.
         * @param message AiAgentConfig
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: p2p.AiAgentConfig, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this AiAgentConfig to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for AiAgentConfig
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace AiAgentConfig {

        /** Properties of an AiAgentConfig. */
        interface $Properties {

            /** AiAgentConfig baseUrl */
            baseUrl?: (string|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of an AiAgentConfig. */
        type $Shape = p2p.AiAgentConfig.$Properties;
    }

    /**
     * Properties of a UserServerConfig.
     * @deprecated Use p2p.UserServerConfig.$Properties instead.
     */
    interface IUserServerConfig extends p2p.UserServerConfig.$Properties {
    }

    /** Represents a UserServerConfig. */
    class UserServerConfig {

        /**
         * Constructs a new UserServerConfig.
         * @param [properties] Properties to set
         */
        constructor(properties?: p2p.UserServerConfig.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** UserServerConfig peerId. */
        peerId?: (string|null);

        /** UserServerConfig webPeerId. */
        webPeerId?: (string|null);

        /** UserServerConfig webPeerAddrs. */
        webPeerAddrs: string[];

        /** UserServerConfig inviterCoin. */
        inviterCoin: number;

        /** UserServerConfig inviteeCoin. */
        inviteeCoin: number;

        /** UserServerConfig inviterFeedbackDuration. */
        inviterFeedbackDuration: number;

        /** UserServerConfig _peerId. */
        _peerId?: "peerId";

        /** UserServerConfig _webPeerId. */
        _webPeerId?: "webPeerId";

        /**
         * Creates a new UserServerConfig instance using the specified properties.
         * @param [properties] Properties to set
         * @returns UserServerConfig instance
         */
        static create(properties: p2p.UserServerConfig.$Shape): p2p.UserServerConfig & p2p.UserServerConfig.$Shape;
        static create(properties?: p2p.UserServerConfig.$Properties): p2p.UserServerConfig;

        /**
         * Encodes the specified UserServerConfig message. Does not implicitly {@link p2p.UserServerConfig.verify|verify} messages.
         * @param message UserServerConfig message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: p2p.UserServerConfig.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified UserServerConfig message, length delimited. Does not implicitly {@link p2p.UserServerConfig.verify|verify} messages.
         * @param message UserServerConfig message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: p2p.UserServerConfig.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a UserServerConfig message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {p2p.UserServerConfig & p2p.UserServerConfig.$Shape} UserServerConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): p2p.UserServerConfig & p2p.UserServerConfig.$Shape;

        /**
         * Decodes a UserServerConfig message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {p2p.UserServerConfig & p2p.UserServerConfig.$Shape} UserServerConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): p2p.UserServerConfig & p2p.UserServerConfig.$Shape;

        /**
         * Verifies a UserServerConfig message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a UserServerConfig message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns UserServerConfig
         */
        static fromObject(object: { [k: string]: any }): p2p.UserServerConfig;

        /**
         * Creates a plain object from a UserServerConfig message. Also converts values to other types if specified.
         * @param message UserServerConfig
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: p2p.UserServerConfig, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this UserServerConfig to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for UserServerConfig
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace UserServerConfig {

        /** Properties of a UserServerConfig. */
        interface $Properties {

            /** UserServerConfig peerId */
            peerId?: (string|null);

            /** UserServerConfig webPeerId */
            webPeerId?: (string|null);

            /** UserServerConfig webPeerAddrs */
            webPeerAddrs?: (string[]|null);

            /** UserServerConfig inviterCoin */
            inviterCoin?: (number|null);

            /** UserServerConfig inviteeCoin */
            inviteeCoin?: (number|null);

            /** UserServerConfig inviterFeedbackDuration */
            inviterFeedbackDuration?: (number|null);

            /** UserServerConfig _peerId */
            _peerId?: "peerId";

            /** UserServerConfig _webPeerId */
            _webPeerId?: "webPeerId";

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Narrowed shape of a UserServerConfig. */
        type $Shape = {
          peerId?: string|null;
          webPeerId?: string|null;
          webPeerAddrs?: string[]|null;
          inviterCoin?: number|null;
          inviteeCoin?: number|null;
          inviterFeedbackDuration?: number|null;
          $unknowns?: Uint8Array[];
        } & (
          ({ _peerId?: undefined; peerId?: null }|{ _peerId?: "peerId"; peerId: string })
        ) & (
          ({ _webPeerId?: undefined; webPeerId?: null }|{ _webPeerId?: "webPeerId"; webPeerId: string })
        );
    }

    /**
     * Properties of a SourceConfig.
     * @deprecated Use p2p.SourceConfig.$Properties instead.
     */
    interface ISourceConfig extends p2p.SourceConfig.$Properties {
    }

    /** Represents a SourceConfig. */
    class SourceConfig {

        /**
         * Constructs a new SourceConfig.
         * @param [properties] Properties to set
         */
        constructor(properties?: p2p.SourceConfig.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** SourceConfig official. */
        official: string[];

        /** SourceConfig great. */
        great: string[];

        /** SourceConfig blockedAdd. */
        blockedAdd: string[];

        /** SourceConfig blockedViewAndAdd. */
        blockedViewAndAdd: string[];

        /** SourceConfig regionAccessPolicies. */
        regionAccessPolicies: p2p.RegionSourceAccessPolicy.$Properties[];

        /**
         * Creates a new SourceConfig instance using the specified properties.
         * @param [properties] Properties to set
         * @returns SourceConfig instance
         */
        static create(properties: p2p.SourceConfig.$Shape): p2p.SourceConfig & p2p.SourceConfig.$Shape;
        static create(properties?: p2p.SourceConfig.$Properties): p2p.SourceConfig;

        /**
         * Encodes the specified SourceConfig message. Does not implicitly {@link p2p.SourceConfig.verify|verify} messages.
         * @param message SourceConfig message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: p2p.SourceConfig.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified SourceConfig message, length delimited. Does not implicitly {@link p2p.SourceConfig.verify|verify} messages.
         * @param message SourceConfig message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: p2p.SourceConfig.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a SourceConfig message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {p2p.SourceConfig & p2p.SourceConfig.$Shape} SourceConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): p2p.SourceConfig & p2p.SourceConfig.$Shape;

        /**
         * Decodes a SourceConfig message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {p2p.SourceConfig & p2p.SourceConfig.$Shape} SourceConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): p2p.SourceConfig & p2p.SourceConfig.$Shape;

        /**
         * Verifies a SourceConfig message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a SourceConfig message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns SourceConfig
         */
        static fromObject(object: { [k: string]: any }): p2p.SourceConfig;

        /**
         * Creates a plain object from a SourceConfig message. Also converts values to other types if specified.
         * @param message SourceConfig
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: p2p.SourceConfig, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this SourceConfig to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for SourceConfig
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace SourceConfig {

        /** Properties of a SourceConfig. */
        interface $Properties {

            /** SourceConfig official */
            official?: (string[]|null);

            /** SourceConfig great */
            great?: (string[]|null);

            /** SourceConfig blockedAdd */
            blockedAdd?: (string[]|null);

            /** SourceConfig blockedViewAndAdd */
            blockedViewAndAdd?: (string[]|null);

            /** SourceConfig regionAccessPolicies */
            regionAccessPolicies?: (p2p.RegionSourceAccessPolicy.$Properties[]|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a SourceConfig. */
        type $Shape = p2p.SourceConfig.$Properties;
    }

    /**
     * Properties of a RegionSourceAccessPolicy.
     * @deprecated Use p2p.RegionSourceAccessPolicy.$Properties instead.
     */
    interface IRegionSourceAccessPolicy extends p2p.RegionSourceAccessPolicy.$Properties {
    }

    /** Represents a RegionSourceAccessPolicy. */
    class RegionSourceAccessPolicy {

        /**
         * Constructs a new RegionSourceAccessPolicy.
         * @param [properties] Properties to set
         */
        constructor(properties?: p2p.RegionSourceAccessPolicy.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** RegionSourceAccessPolicy countryCode. */
        countryCode: string;

        /** RegionSourceAccessPolicy allowedAdd. */
        allowedAdd: string[];

        /** RegionSourceAccessPolicy allowedViewAndAdd. */
        allowedViewAndAdd: string[];

        /** RegionSourceAccessPolicy blockedAdd. */
        blockedAdd: string[];

        /** RegionSourceAccessPolicy blockedViewAndAdd. */
        blockedViewAndAdd: string[];

        /**
         * Creates a new RegionSourceAccessPolicy instance using the specified properties.
         * @param [properties] Properties to set
         * @returns RegionSourceAccessPolicy instance
         */
        static create(properties: p2p.RegionSourceAccessPolicy.$Shape): p2p.RegionSourceAccessPolicy & p2p.RegionSourceAccessPolicy.$Shape;
        static create(properties?: p2p.RegionSourceAccessPolicy.$Properties): p2p.RegionSourceAccessPolicy;

        /**
         * Encodes the specified RegionSourceAccessPolicy message. Does not implicitly {@link p2p.RegionSourceAccessPolicy.verify|verify} messages.
         * @param message RegionSourceAccessPolicy message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: p2p.RegionSourceAccessPolicy.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified RegionSourceAccessPolicy message, length delimited. Does not implicitly {@link p2p.RegionSourceAccessPolicy.verify|verify} messages.
         * @param message RegionSourceAccessPolicy message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: p2p.RegionSourceAccessPolicy.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a RegionSourceAccessPolicy message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {p2p.RegionSourceAccessPolicy & p2p.RegionSourceAccessPolicy.$Shape} RegionSourceAccessPolicy
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): p2p.RegionSourceAccessPolicy & p2p.RegionSourceAccessPolicy.$Shape;

        /**
         * Decodes a RegionSourceAccessPolicy message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {p2p.RegionSourceAccessPolicy & p2p.RegionSourceAccessPolicy.$Shape} RegionSourceAccessPolicy
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): p2p.RegionSourceAccessPolicy & p2p.RegionSourceAccessPolicy.$Shape;

        /**
         * Verifies a RegionSourceAccessPolicy message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a RegionSourceAccessPolicy message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns RegionSourceAccessPolicy
         */
        static fromObject(object: { [k: string]: any }): p2p.RegionSourceAccessPolicy;

        /**
         * Creates a plain object from a RegionSourceAccessPolicy message. Also converts values to other types if specified.
         * @param message RegionSourceAccessPolicy
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: p2p.RegionSourceAccessPolicy, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this RegionSourceAccessPolicy to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for RegionSourceAccessPolicy
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace RegionSourceAccessPolicy {

        /** Properties of a RegionSourceAccessPolicy. */
        interface $Properties {

            /** RegionSourceAccessPolicy countryCode */
            countryCode?: (string|null);

            /** RegionSourceAccessPolicy allowedAdd */
            allowedAdd?: (string[]|null);

            /** RegionSourceAccessPolicy allowedViewAndAdd */
            allowedViewAndAdd?: (string[]|null);

            /** RegionSourceAccessPolicy blockedAdd */
            blockedAdd?: (string[]|null);

            /** RegionSourceAccessPolicy blockedViewAndAdd */
            blockedViewAndAdd?: (string[]|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a RegionSourceAccessPolicy. */
        type $Shape = p2p.RegionSourceAccessPolicy.$Properties;
    }
}

/** Namespace common. */
export namespace common {

    /** Namespace PackageType. */
    namespace PackageType {

        /** Enum enum. */
        enum Enum {

            /** NONE value */
            NONE = 0
        }
    }
}
