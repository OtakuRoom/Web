import * as $protobuf from "protobufjs/minimal.js";
import Long = require("long");

/** Namespace p2p. */
export namespace p2p {

    /**
     * Properties of a Source.
     * @deprecated Use p2p.Source.$Properties instead.
     */
    interface ISource extends p2p.Source.$Properties {
    }

    /** Represents a Source. */
    class Source {

        /**
         * Constructs a new Source.
         * @param [properties] Properties to set
         */
        constructor(properties?: p2p.Source.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** Source name. */
        name: string;

        /** Source description. */
        description: string;

        /** Source publisherName. */
        publisherName: string;

        /** Source manifests. */
        manifests: album.Manifest.$Properties[];

        /** Source iconBytes. */
        iconBytes: Uint8Array;

        /** Source tagIds. */
        tagIds: number[];

        /** Source tags. */
        tags: { [k: string]: p2p.Tag.$Properties };

        /** Source filters. */
        filters: album.Filter.$Properties[];

        /** Source giftAdvertisement. */
        giftAdvertisement?: (p2p.SourceAdvertisementConfig.$Properties|null);

        /** Source publishedTimestamp. */
        publishedTimestamp: number;

        /**
         * Creates a new Source instance using the specified properties.
         * @param [properties] Properties to set
         * @returns Source instance
         */
        static create(properties: p2p.Source.$Shape): p2p.Source & p2p.Source.$Shape;
        static create(properties?: p2p.Source.$Properties): p2p.Source;

        /**
         * Encodes the specified Source message. Does not implicitly {@link p2p.Source.verify|verify} messages.
         * @param message Source message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: p2p.Source.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified Source message, length delimited. Does not implicitly {@link p2p.Source.verify|verify} messages.
         * @param message Source message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: p2p.Source.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a Source message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {p2p.Source & p2p.Source.$Shape} Source
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): p2p.Source & p2p.Source.$Shape;

        /**
         * Decodes a Source message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {p2p.Source & p2p.Source.$Shape} Source
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): p2p.Source & p2p.Source.$Shape;

        /**
         * Verifies a Source message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a Source message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns Source
         */
        static fromObject(object: { [k: string]: any }): p2p.Source;

        /**
         * Creates a plain object from a Source message. Also converts values to other types if specified.
         * @param message Source
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: p2p.Source, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this Source to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for Source
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace Source {

        /** Properties of a Source. */
        interface $Properties {

            /** Source name */
            name?: (string|null);

            /** Source description */
            description?: (string|null);

            /** Source publisherName */
            publisherName?: (string|null);

            /** Source manifests */
            manifests?: (album.Manifest.$Properties[]|null);

            /** Source iconBytes */
            iconBytes?: (Uint8Array|null);

            /** Source tagIds */
            tagIds?: (number[]|null);

            /** Source tags */
            tags?: ({ [k: string]: p2p.Tag.$Properties }|null);

            /** Source filters */
            filters?: (album.Filter.$Properties[]|null);

            /** Source giftAdvertisement */
            giftAdvertisement?: (p2p.SourceAdvertisementConfig.$Properties|null);

            /** Source publishedTimestamp */
            publishedTimestamp?: (number|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a Source. */
        type $Shape = p2p.Source.$Properties;
    }

    /**
     * Properties of a SourceAdvertisementConfig.
     * @deprecated Use p2p.SourceAdvertisementConfig.$Properties instead.
     */
    interface ISourceAdvertisementConfig extends p2p.SourceAdvertisementConfig.$Properties {
    }

    /** Represents a SourceAdvertisementConfig. */
    class SourceAdvertisementConfig {

        /**
         * Constructs a new SourceAdvertisementConfig.
         * @param [properties] Properties to set
         */
        constructor(properties?: p2p.SourceAdvertisementConfig.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** SourceAdvertisementConfig enabled. */
        enabled: boolean;

        /** SourceAdvertisementConfig advertisements. */
        advertisements: p2p.Advertisement.$Properties[];

        /**
         * Creates a new SourceAdvertisementConfig instance using the specified properties.
         * @param [properties] Properties to set
         * @returns SourceAdvertisementConfig instance
         */
        static create(properties: p2p.SourceAdvertisementConfig.$Shape): p2p.SourceAdvertisementConfig & p2p.SourceAdvertisementConfig.$Shape;
        static create(properties?: p2p.SourceAdvertisementConfig.$Properties): p2p.SourceAdvertisementConfig;

        /**
         * Encodes the specified SourceAdvertisementConfig message. Does not implicitly {@link p2p.SourceAdvertisementConfig.verify|verify} messages.
         * @param message SourceAdvertisementConfig message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: p2p.SourceAdvertisementConfig.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified SourceAdvertisementConfig message, length delimited. Does not implicitly {@link p2p.SourceAdvertisementConfig.verify|verify} messages.
         * @param message SourceAdvertisementConfig message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: p2p.SourceAdvertisementConfig.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a SourceAdvertisementConfig message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {p2p.SourceAdvertisementConfig & p2p.SourceAdvertisementConfig.$Shape} SourceAdvertisementConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): p2p.SourceAdvertisementConfig & p2p.SourceAdvertisementConfig.$Shape;

        /**
         * Decodes a SourceAdvertisementConfig message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {p2p.SourceAdvertisementConfig & p2p.SourceAdvertisementConfig.$Shape} SourceAdvertisementConfig
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): p2p.SourceAdvertisementConfig & p2p.SourceAdvertisementConfig.$Shape;

        /**
         * Verifies a SourceAdvertisementConfig message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a SourceAdvertisementConfig message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns SourceAdvertisementConfig
         */
        static fromObject(object: { [k: string]: any }): p2p.SourceAdvertisementConfig;

        /**
         * Creates a plain object from a SourceAdvertisementConfig message. Also converts values to other types if specified.
         * @param message SourceAdvertisementConfig
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: p2p.SourceAdvertisementConfig, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this SourceAdvertisementConfig to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for SourceAdvertisementConfig
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace SourceAdvertisementConfig {

        /** Properties of a SourceAdvertisementConfig. */
        interface $Properties {

            /** SourceAdvertisementConfig enabled */
            enabled?: (boolean|null);

            /** SourceAdvertisementConfig advertisements */
            advertisements?: (p2p.Advertisement.$Properties[]|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a SourceAdvertisementConfig. */
        type $Shape = p2p.SourceAdvertisementConfig.$Properties;
    }

    /**
     * Properties of an Advertisement.
     * @deprecated Use p2p.Advertisement.$Properties instead.
     */
    interface IAdvertisement extends p2p.Advertisement.$Properties {
    }

    /** Represents an Advertisement. */
    class Advertisement {

        /**
         * Constructs a new Advertisement.
         * @param [properties] Properties to set
         */
        constructor(properties?: p2p.Advertisement.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** Advertisement url. */
        url: string;

        /** Advertisement weight. */
        weight: number;

        /** Advertisement r18. */
        r18: boolean;

        /**
         * Creates a new Advertisement instance using the specified properties.
         * @param [properties] Properties to set
         * @returns Advertisement instance
         */
        static create(properties: p2p.Advertisement.$Shape): p2p.Advertisement & p2p.Advertisement.$Shape;
        static create(properties?: p2p.Advertisement.$Properties): p2p.Advertisement;

        /**
         * Encodes the specified Advertisement message. Does not implicitly {@link p2p.Advertisement.verify|verify} messages.
         * @param message Advertisement message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: p2p.Advertisement.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified Advertisement message, length delimited. Does not implicitly {@link p2p.Advertisement.verify|verify} messages.
         * @param message Advertisement message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: p2p.Advertisement.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes an Advertisement message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {p2p.Advertisement & p2p.Advertisement.$Shape} Advertisement
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): p2p.Advertisement & p2p.Advertisement.$Shape;

        /**
         * Decodes an Advertisement message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {p2p.Advertisement & p2p.Advertisement.$Shape} Advertisement
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): p2p.Advertisement & p2p.Advertisement.$Shape;

        /**
         * Verifies an Advertisement message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates an Advertisement message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns Advertisement
         */
        static fromObject(object: { [k: string]: any }): p2p.Advertisement;

        /**
         * Creates a plain object from an Advertisement message. Also converts values to other types if specified.
         * @param message Advertisement
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: p2p.Advertisement, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this Advertisement to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for Advertisement
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace Advertisement {

        /** Properties of an Advertisement. */
        interface $Properties {

            /** Advertisement url */
            url?: (string|null);

            /** Advertisement weight */
            weight?: (number|null);

            /** Advertisement r18 */
            r18?: (boolean|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of an Advertisement. */
        type $Shape = p2p.Advertisement.$Properties;
    }

    /**
     * Properties of a Tag.
     * @deprecated Use p2p.Tag.$Properties instead.
     */
    interface ITag extends p2p.Tag.$Properties {
    }

    /** Represents a Tag. */
    class Tag {

        /**
         * Constructs a new Tag.
         * @param [properties] Properties to set
         */
        constructor(properties?: p2p.Tag.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** Tag l10nName. */
        l10nName: { [k: string]: string };

        /**
         * Creates a new Tag instance using the specified properties.
         * @param [properties] Properties to set
         * @returns Tag instance
         */
        static create(properties: p2p.Tag.$Shape): p2p.Tag & p2p.Tag.$Shape;
        static create(properties?: p2p.Tag.$Properties): p2p.Tag;

        /**
         * Encodes the specified Tag message. Does not implicitly {@link p2p.Tag.verify|verify} messages.
         * @param message Tag message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: p2p.Tag.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified Tag message, length delimited. Does not implicitly {@link p2p.Tag.verify|verify} messages.
         * @param message Tag message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: p2p.Tag.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a Tag message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {p2p.Tag & p2p.Tag.$Shape} Tag
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): p2p.Tag & p2p.Tag.$Shape;

        /**
         * Decodes a Tag message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {p2p.Tag & p2p.Tag.$Shape} Tag
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): p2p.Tag & p2p.Tag.$Shape;

        /**
         * Verifies a Tag message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a Tag message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns Tag
         */
        static fromObject(object: { [k: string]: any }): p2p.Tag;

        /**
         * Creates a plain object from a Tag message. Also converts values to other types if specified.
         * @param message Tag
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: p2p.Tag, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this Tag to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for Tag
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace Tag {

        /** Properties of a Tag. */
        interface $Properties {

            /** Tag l10nName */
            l10nName?: ({ [k: string]: string }|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a Tag. */
        type $Shape = p2p.Tag.$Properties;
    }
}

/** Namespace album. */
export namespace album {

    /**
     * Properties of a Filter.
     * @deprecated Use album.Filter.$Properties instead.
     */
    interface IFilter extends album.Filter.$Properties {
    }

    /** Represents a Filter. */
    class Filter {

        /**
         * Constructs a new Filter.
         * @param [properties] Properties to set
         */
        constructor(properties?: album.Filter.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** Filter name. */
        name: string;

        /** Filter identity. */
        identity: string;

        /** Filter code. */
        code: string;

        /**
         * Creates a new Filter instance using the specified properties.
         * @param [properties] Properties to set
         * @returns Filter instance
         */
        static create(properties: album.Filter.$Shape): album.Filter & album.Filter.$Shape;
        static create(properties?: album.Filter.$Properties): album.Filter;

        /**
         * Encodes the specified Filter message. Does not implicitly {@link album.Filter.verify|verify} messages.
         * @param message Filter message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: album.Filter.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified Filter message, length delimited. Does not implicitly {@link album.Filter.verify|verify} messages.
         * @param message Filter message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: album.Filter.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a Filter message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {album.Filter & album.Filter.$Shape} Filter
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): album.Filter & album.Filter.$Shape;

        /**
         * Decodes a Filter message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {album.Filter & album.Filter.$Shape} Filter
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): album.Filter & album.Filter.$Shape;

        /**
         * Verifies a Filter message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a Filter message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns Filter
         */
        static fromObject(object: { [k: string]: any }): album.Filter;

        /**
         * Creates a plain object from a Filter message. Also converts values to other types if specified.
         * @param message Filter
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: album.Filter, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this Filter to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for Filter
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace Filter {

        /** Properties of a Filter. */
        interface $Properties {

            /** Filter name */
            name?: (string|null);

            /** Filter identity */
            identity?: (string|null);

            /** Filter code */
            code?: (string|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a Filter. */
        type $Shape = album.Filter.$Properties;
    }

    /**
     * Properties of a Manifest.
     * @deprecated Use album.Manifest.$Properties instead.
     */
    interface IManifest extends album.Manifest.$Properties {
    }

    /** Represents a Manifest. */
    class Manifest {

        /**
         * Constructs a new Manifest.
         * @param [properties] Properties to set
         */
        constructor(properties?: album.Manifest.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** Manifest sourceAddress. */
        sourceAddress: string;

        /** Manifest metaIpfsHash. */
        metaIpfsHash: string;

        /** Manifest extendIpfsHash. */
        extendIpfsHash: string;

        /** Manifest albumNum. */
        albumNum: number;

        /** Manifest sceneNum. */
        sceneNum: number;

        /** Manifest size. */
        size: (number|Long);

        /**
         * Creates a new Manifest instance using the specified properties.
         * @param [properties] Properties to set
         * @returns Manifest instance
         */
        static create(properties: album.Manifest.$Shape): album.Manifest & album.Manifest.$Shape;
        static create(properties?: album.Manifest.$Properties): album.Manifest;

        /**
         * Encodes the specified Manifest message. Does not implicitly {@link album.Manifest.verify|verify} messages.
         * @param message Manifest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: album.Manifest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified Manifest message, length delimited. Does not implicitly {@link album.Manifest.verify|verify} messages.
         * @param message Manifest message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: album.Manifest.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a Manifest message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {album.Manifest & album.Manifest.$Shape} Manifest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): album.Manifest & album.Manifest.$Shape;

        /**
         * Decodes a Manifest message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {album.Manifest & album.Manifest.$Shape} Manifest
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): album.Manifest & album.Manifest.$Shape;

        /**
         * Verifies a Manifest message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a Manifest message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns Manifest
         */
        static fromObject(object: { [k: string]: any }): album.Manifest;

        /**
         * Creates a plain object from a Manifest message. Also converts values to other types if specified.
         * @param message Manifest
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: album.Manifest, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this Manifest to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for Manifest
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace Manifest {

        /** Properties of a Manifest. */
        interface $Properties {

            /** Manifest sourceAddress */
            sourceAddress?: (string|null);

            /** Manifest metaIpfsHash */
            metaIpfsHash?: (string|null);

            /** Manifest extendIpfsHash */
            extendIpfsHash?: (string|null);

            /** Manifest albumNum */
            albumNum?: (number|null);

            /** Manifest sceneNum */
            sceneNum?: (number|null);

            /** Manifest size */
            size?: (number|Long|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a Manifest. */
        type $Shape = album.Manifest.$Properties;
    }

    /**
     * Properties of an AlbumMetaList.
     * @deprecated Use album.AlbumMetaList.$Properties instead.
     */
    interface IAlbumMetaList extends album.AlbumMetaList.$Properties {
    }

    /** Represents an AlbumMetaList. */
    class AlbumMetaList {

        /**
         * Constructs a new AlbumMetaList.
         * @param [properties] Properties to set
         */
        constructor(properties?: album.AlbumMetaList.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** AlbumMetaList albums. */
        albums: album.AlbumMeta.$Properties[];

        /**
         * Creates a new AlbumMetaList instance using the specified properties.
         * @param [properties] Properties to set
         * @returns AlbumMetaList instance
         */
        static create(properties: album.AlbumMetaList.$Shape): album.AlbumMetaList & album.AlbumMetaList.$Shape;
        static create(properties?: album.AlbumMetaList.$Properties): album.AlbumMetaList;

        /**
         * Encodes the specified AlbumMetaList message. Does not implicitly {@link album.AlbumMetaList.verify|verify} messages.
         * @param message AlbumMetaList message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: album.AlbumMetaList.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified AlbumMetaList message, length delimited. Does not implicitly {@link album.AlbumMetaList.verify|verify} messages.
         * @param message AlbumMetaList message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: album.AlbumMetaList.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes an AlbumMetaList message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {album.AlbumMetaList & album.AlbumMetaList.$Shape} AlbumMetaList
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): album.AlbumMetaList & album.AlbumMetaList.$Shape;

        /**
         * Decodes an AlbumMetaList message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {album.AlbumMetaList & album.AlbumMetaList.$Shape} AlbumMetaList
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): album.AlbumMetaList & album.AlbumMetaList.$Shape;

        /**
         * Verifies an AlbumMetaList message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates an AlbumMetaList message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns AlbumMetaList
         */
        static fromObject(object: { [k: string]: any }): album.AlbumMetaList;

        /**
         * Creates a plain object from an AlbumMetaList message. Also converts values to other types if specified.
         * @param message AlbumMetaList
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: album.AlbumMetaList, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this AlbumMetaList to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for AlbumMetaList
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace AlbumMetaList {

        /** Properties of an AlbumMetaList. */
        interface $Properties {

            /** AlbumMetaList albums */
            albums?: (album.AlbumMeta.$Properties[]|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of an AlbumMetaList. */
        type $Shape = album.AlbumMetaList.$Properties;
    }

    /**
     * Properties of an AlbumMeta.
     * @deprecated Use album.AlbumMeta.$Properties instead.
     */
    interface IAlbumMeta extends album.AlbumMeta.$Properties {
    }

    /** Represents an AlbumMeta. */
    class AlbumMeta {

        /**
         * Constructs a new AlbumMeta.
         * @param [properties] Properties to set
         */
        constructor(properties?: album.AlbumMeta.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** AlbumMeta publicKey. */
        publicKey: Uint8Array;

        /** AlbumMeta identity. */
        identity: string;

        /** AlbumMeta signature. */
        signature: Uint8Array;

        /** AlbumMeta ipfsHash. */
        ipfsHash: string;

        /** AlbumMeta ipfsHashSignature. */
        ipfsHashSignature: Uint8Array;

        /** AlbumMeta version. */
        version: number;

        /** AlbumMeta name. */
        name: string;

        /** AlbumMeta sceneNum. */
        sceneNum: number;

        /** AlbumMeta systemTagIds. */
        systemTagIds: number[];

        /** AlbumMeta customTagKeys. */
        customTagKeys: string[];

        /** AlbumMeta size. */
        size: (number|Long);

        /** AlbumMeta baseRating. */
        baseRating: number;

        /** AlbumMeta firstPublishedTimestamp. */
        firstPublishedTimestamp: number;

        /** AlbumMeta publishedTimestamp. */
        publishedTimestamp: number;

        /**
         * Creates a new AlbumMeta instance using the specified properties.
         * @param [properties] Properties to set
         * @returns AlbumMeta instance
         */
        static create(properties: album.AlbumMeta.$Shape): album.AlbumMeta & album.AlbumMeta.$Shape;
        static create(properties?: album.AlbumMeta.$Properties): album.AlbumMeta;

        /**
         * Encodes the specified AlbumMeta message. Does not implicitly {@link album.AlbumMeta.verify|verify} messages.
         * @param message AlbumMeta message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: album.AlbumMeta.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified AlbumMeta message, length delimited. Does not implicitly {@link album.AlbumMeta.verify|verify} messages.
         * @param message AlbumMeta message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: album.AlbumMeta.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes an AlbumMeta message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {album.AlbumMeta & album.AlbumMeta.$Shape} AlbumMeta
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): album.AlbumMeta & album.AlbumMeta.$Shape;

        /**
         * Decodes an AlbumMeta message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {album.AlbumMeta & album.AlbumMeta.$Shape} AlbumMeta
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): album.AlbumMeta & album.AlbumMeta.$Shape;

        /**
         * Verifies an AlbumMeta message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates an AlbumMeta message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns AlbumMeta
         */
        static fromObject(object: { [k: string]: any }): album.AlbumMeta;

        /**
         * Creates a plain object from an AlbumMeta message. Also converts values to other types if specified.
         * @param message AlbumMeta
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: album.AlbumMeta, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this AlbumMeta to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for AlbumMeta
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace AlbumMeta {

        /** Properties of an AlbumMeta. */
        interface $Properties {

            /** AlbumMeta publicKey */
            publicKey?: (Uint8Array|null);

            /** AlbumMeta identity */
            identity?: (string|null);

            /** AlbumMeta signature */
            signature?: (Uint8Array|null);

            /** AlbumMeta ipfsHash */
            ipfsHash?: (string|null);

            /** AlbumMeta ipfsHashSignature */
            ipfsHashSignature?: (Uint8Array|null);

            /** AlbumMeta version */
            version?: (number|null);

            /** AlbumMeta name */
            name?: (string|null);

            /** AlbumMeta sceneNum */
            sceneNum?: (number|null);

            /** AlbumMeta systemTagIds */
            systemTagIds?: (number[]|null);

            /** AlbumMeta customTagKeys */
            customTagKeys?: (string[]|null);

            /** AlbumMeta size */
            size?: (number|Long|null);

            /** AlbumMeta baseRating */
            baseRating?: (number|null);

            /** AlbumMeta firstPublishedTimestamp */
            firstPublishedTimestamp?: (number|null);

            /** AlbumMeta publishedTimestamp */
            publishedTimestamp?: (number|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of an AlbumMeta. */
        type $Shape = album.AlbumMeta.$Properties;
    }

    /**
     * Properties of an AlbumExtendList.
     * @deprecated Use album.AlbumExtendList.$Properties instead.
     */
    interface IAlbumExtendList extends album.AlbumExtendList.$Properties {
    }

    /** Represents an AlbumExtendList. */
    class AlbumExtendList {

        /**
         * Constructs a new AlbumExtendList.
         * @param [properties] Properties to set
         */
        constructor(properties?: album.AlbumExtendList.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** AlbumExtendList albums. */
        albums: album.AlbumExtend.$Properties[];

        /**
         * Creates a new AlbumExtendList instance using the specified properties.
         * @param [properties] Properties to set
         * @returns AlbumExtendList instance
         */
        static create(properties: album.AlbumExtendList.$Shape): album.AlbumExtendList & album.AlbumExtendList.$Shape;
        static create(properties?: album.AlbumExtendList.$Properties): album.AlbumExtendList;

        /**
         * Encodes the specified AlbumExtendList message. Does not implicitly {@link album.AlbumExtendList.verify|verify} messages.
         * @param message AlbumExtendList message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: album.AlbumExtendList.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified AlbumExtendList message, length delimited. Does not implicitly {@link album.AlbumExtendList.verify|verify} messages.
         * @param message AlbumExtendList message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: album.AlbumExtendList.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes an AlbumExtendList message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {album.AlbumExtendList & album.AlbumExtendList.$Shape} AlbumExtendList
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): album.AlbumExtendList & album.AlbumExtendList.$Shape;

        /**
         * Decodes an AlbumExtendList message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {album.AlbumExtendList & album.AlbumExtendList.$Shape} AlbumExtendList
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): album.AlbumExtendList & album.AlbumExtendList.$Shape;

        /**
         * Verifies an AlbumExtendList message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates an AlbumExtendList message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns AlbumExtendList
         */
        static fromObject(object: { [k: string]: any }): album.AlbumExtendList;

        /**
         * Creates a plain object from an AlbumExtendList message. Also converts values to other types if specified.
         * @param message AlbumExtendList
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: album.AlbumExtendList, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this AlbumExtendList to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for AlbumExtendList
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace AlbumExtendList {

        /** Properties of an AlbumExtendList. */
        interface $Properties {

            /** AlbumExtendList albums */
            albums?: (album.AlbumExtend.$Properties[]|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of an AlbumExtendList. */
        type $Shape = album.AlbumExtendList.$Properties;
    }

    /**
     * Properties of an AlbumExtend.
     * @deprecated Use album.AlbumExtend.$Properties instead.
     */
    interface IAlbumExtend extends album.AlbumExtend.$Properties {
    }

    /** Represents an AlbumExtend. */
    class AlbumExtend {

        /**
         * Constructs a new AlbumExtend.
         * @param [properties] Properties to set
         */
        constructor(properties?: album.AlbumExtend.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** AlbumExtend identity. */
        identity: string;

        /** AlbumExtend weight. */
        weight: number;

        /** AlbumExtend rating. */
        rating: number;

        /** AlbumExtend ratingNum. */
        ratingNum: number;

        /** AlbumExtend totalRating. */
        totalRating: number;

        /** AlbumExtend sceneRatingNumSum. */
        sceneRatingNumSum: (number|Long);

        /** AlbumExtend sceneTotalRatingSum. */
        sceneTotalRatingSum: (number|Long);

        /**
         * Creates a new AlbumExtend instance using the specified properties.
         * @param [properties] Properties to set
         * @returns AlbumExtend instance
         */
        static create(properties: album.AlbumExtend.$Shape): album.AlbumExtend & album.AlbumExtend.$Shape;
        static create(properties?: album.AlbumExtend.$Properties): album.AlbumExtend;

        /**
         * Encodes the specified AlbumExtend message. Does not implicitly {@link album.AlbumExtend.verify|verify} messages.
         * @param message AlbumExtend message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: album.AlbumExtend.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified AlbumExtend message, length delimited. Does not implicitly {@link album.AlbumExtend.verify|verify} messages.
         * @param message AlbumExtend message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: album.AlbumExtend.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes an AlbumExtend message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {album.AlbumExtend & album.AlbumExtend.$Shape} AlbumExtend
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): album.AlbumExtend & album.AlbumExtend.$Shape;

        /**
         * Decodes an AlbumExtend message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {album.AlbumExtend & album.AlbumExtend.$Shape} AlbumExtend
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): album.AlbumExtend & album.AlbumExtend.$Shape;

        /**
         * Verifies an AlbumExtend message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates an AlbumExtend message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns AlbumExtend
         */
        static fromObject(object: { [k: string]: any }): album.AlbumExtend;

        /**
         * Creates a plain object from an AlbumExtend message. Also converts values to other types if specified.
         * @param message AlbumExtend
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: album.AlbumExtend, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this AlbumExtend to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for AlbumExtend
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace AlbumExtend {

        /** Properties of an AlbumExtend. */
        interface $Properties {

            /** AlbumExtend identity */
            identity?: (string|null);

            /** AlbumExtend weight */
            weight?: (number|null);

            /** AlbumExtend rating */
            rating?: (number|null);

            /** AlbumExtend ratingNum */
            ratingNum?: (number|null);

            /** AlbumExtend totalRating */
            totalRating?: (number|null);

            /** AlbumExtend sceneRatingNumSum */
            sceneRatingNumSum?: (number|Long|null);

            /** AlbumExtend sceneTotalRatingSum */
            sceneTotalRatingSum?: (number|Long|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of an AlbumExtend. */
        type $Shape = album.AlbumExtend.$Properties;
    }

    /**
     * Properties of a SceneMetaList.
     * @deprecated Use album.SceneMetaList.$Properties instead.
     */
    interface ISceneMetaList extends album.SceneMetaList.$Properties {
    }

    /** Represents a SceneMetaList. */
    class SceneMetaList {

        /**
         * Constructs a new SceneMetaList.
         * @param [properties] Properties to set
         */
        constructor(properties?: album.SceneMetaList.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** SceneMetaList scenes. */
        scenes: album.SceneMeta.$Properties[];

        /**
         * Creates a new SceneMetaList instance using the specified properties.
         * @param [properties] Properties to set
         * @returns SceneMetaList instance
         */
        static create(properties: album.SceneMetaList.$Shape): album.SceneMetaList & album.SceneMetaList.$Shape;
        static create(properties?: album.SceneMetaList.$Properties): album.SceneMetaList;

        /**
         * Encodes the specified SceneMetaList message. Does not implicitly {@link album.SceneMetaList.verify|verify} messages.
         * @param message SceneMetaList message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: album.SceneMetaList.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified SceneMetaList message, length delimited. Does not implicitly {@link album.SceneMetaList.verify|verify} messages.
         * @param message SceneMetaList message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: album.SceneMetaList.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a SceneMetaList message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {album.SceneMetaList & album.SceneMetaList.$Shape} SceneMetaList
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): album.SceneMetaList & album.SceneMetaList.$Shape;

        /**
         * Decodes a SceneMetaList message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {album.SceneMetaList & album.SceneMetaList.$Shape} SceneMetaList
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): album.SceneMetaList & album.SceneMetaList.$Shape;

        /**
         * Verifies a SceneMetaList message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a SceneMetaList message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns SceneMetaList
         */
        static fromObject(object: { [k: string]: any }): album.SceneMetaList;

        /**
         * Creates a plain object from a SceneMetaList message. Also converts values to other types if specified.
         * @param message SceneMetaList
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: album.SceneMetaList, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this SceneMetaList to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for SceneMetaList
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace SceneMetaList {

        /** Properties of a SceneMetaList. */
        interface $Properties {

            /** SceneMetaList scenes */
            scenes?: (album.SceneMeta.$Properties[]|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a SceneMetaList. */
        type $Shape = album.SceneMetaList.$Properties;
    }

    /**
     * Properties of a SceneMeta.
     * @deprecated Use album.SceneMeta.$Properties instead.
     */
    interface ISceneMeta extends album.SceneMeta.$Properties {
    }

    /** Represents a SceneMeta. */
    class SceneMeta {

        /**
         * Constructs a new SceneMeta.
         * @param [properties] Properties to set
         */
        constructor(properties?: album.SceneMeta.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** SceneMeta identity. */
        identity: string;

        /** SceneMeta ipfsHash. */
        ipfsHash: string;

        /** SceneMeta version. */
        version: number;

        /** SceneMeta type. */
        type: album.SceneType.Enum;

        /** SceneMeta bookmark. */
        bookmark: string;

        /** SceneMeta actionNum. */
        actionNum: number;

        /** SceneMeta materialNum. */
        materialNum: number;

        /** SceneMeta size. */
        size: number;

        /** SceneMeta thumbnailSize. */
        thumbnailSize?: (common.Size.$Properties|null);

        /** SceneMeta attachmentSize. */
        attachmentSize: (number|Long);

        /**
         * Creates a new SceneMeta instance using the specified properties.
         * @param [properties] Properties to set
         * @returns SceneMeta instance
         */
        static create(properties: album.SceneMeta.$Shape): album.SceneMeta & album.SceneMeta.$Shape;
        static create(properties?: album.SceneMeta.$Properties): album.SceneMeta;

        /**
         * Encodes the specified SceneMeta message. Does not implicitly {@link album.SceneMeta.verify|verify} messages.
         * @param message SceneMeta message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: album.SceneMeta.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified SceneMeta message, length delimited. Does not implicitly {@link album.SceneMeta.verify|verify} messages.
         * @param message SceneMeta message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: album.SceneMeta.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a SceneMeta message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {album.SceneMeta & album.SceneMeta.$Shape} SceneMeta
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): album.SceneMeta & album.SceneMeta.$Shape;

        /**
         * Decodes a SceneMeta message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {album.SceneMeta & album.SceneMeta.$Shape} SceneMeta
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): album.SceneMeta & album.SceneMeta.$Shape;

        /**
         * Verifies a SceneMeta message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a SceneMeta message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns SceneMeta
         */
        static fromObject(object: { [k: string]: any }): album.SceneMeta;

        /**
         * Creates a plain object from a SceneMeta message. Also converts values to other types if specified.
         * @param message SceneMeta
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: album.SceneMeta, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this SceneMeta to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for SceneMeta
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace SceneMeta {

        /** Properties of a SceneMeta. */
        interface $Properties {

            /** SceneMeta identity */
            identity?: (string|null);

            /** SceneMeta ipfsHash */
            ipfsHash?: (string|null);

            /** SceneMeta version */
            version?: (number|null);

            /** SceneMeta type */
            type?: (album.SceneType.Enum|null);

            /** SceneMeta bookmark */
            bookmark?: (string|null);

            /** SceneMeta actionNum */
            actionNum?: (number|null);

            /** SceneMeta materialNum */
            materialNum?: (number|null);

            /** SceneMeta size */
            size?: (number|null);

            /** SceneMeta thumbnailSize */
            thumbnailSize?: (common.Size.$Properties|null);

            /** SceneMeta attachmentSize */
            attachmentSize?: (number|Long|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a SceneMeta. */
        type $Shape = album.SceneMeta.$Properties;
    }

    /**
     * Properties of a SceneType.
     * @deprecated Use album.SceneType.$Properties instead.
     */
    interface ISceneType extends album.SceneType.$Properties {
    }

    /** Represents a SceneType. */
    class SceneType {

        /**
         * Constructs a new SceneType.
         * @param [properties] Properties to set
         */
        constructor(properties?: album.SceneType.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /**
         * Creates a new SceneType instance using the specified properties.
         * @param [properties] Properties to set
         * @returns SceneType instance
         */
        static create(properties: album.SceneType.$Shape): album.SceneType & album.SceneType.$Shape;
        static create(properties?: album.SceneType.$Properties): album.SceneType;

        /**
         * Encodes the specified SceneType message. Does not implicitly {@link album.SceneType.verify|verify} messages.
         * @param message SceneType message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: album.SceneType.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified SceneType message, length delimited. Does not implicitly {@link album.SceneType.verify|verify} messages.
         * @param message SceneType message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: album.SceneType.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a SceneType message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {album.SceneType & album.SceneType.$Shape} SceneType
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): album.SceneType & album.SceneType.$Shape;

        /**
         * Decodes a SceneType message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {album.SceneType & album.SceneType.$Shape} SceneType
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): album.SceneType & album.SceneType.$Shape;

        /**
         * Verifies a SceneType message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a SceneType message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns SceneType
         */
        static fromObject(object: { [k: string]: any }): album.SceneType;

        /**
         * Creates a plain object from a SceneType message. Also converts values to other types if specified.
         * @param message SceneType
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: album.SceneType, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this SceneType to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for SceneType
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace SceneType {

        /** Properties of a SceneType. */
        interface $Properties {

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a SceneType. */
        type $Shape = album.SceneType.$Properties;

        /** Enum enum. */
        enum Enum {

            /** NORMAL value */
            NORMAL = 0,

            /** ATTACHMENT value */
            ATTACHMENT = 1,

            /** VIDEO value */
            VIDEO = 2,

            /** TEXT value */
            TEXT = 3
        }
    }
}

/** Namespace common. */
export namespace common {

    /**
     * Properties of a Size.
     * @deprecated Use common.Size.$Properties instead.
     */
    interface ISize extends common.Size.$Properties {
    }

    /** Represents a Size. */
    class Size {

        /**
         * Constructs a new Size.
         * @param [properties] Properties to set
         */
        constructor(properties?: common.Size.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** Size width. */
        width: number;

        /** Size height. */
        height: number;

        /**
         * Creates a new Size instance using the specified properties.
         * @param [properties] Properties to set
         * @returns Size instance
         */
        static create(properties: common.Size.$Shape): common.Size & common.Size.$Shape;
        static create(properties?: common.Size.$Properties): common.Size;

        /**
         * Encodes the specified Size message. Does not implicitly {@link common.Size.verify|verify} messages.
         * @param message Size message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: common.Size.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified Size message, length delimited. Does not implicitly {@link common.Size.verify|verify} messages.
         * @param message Size message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: common.Size.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a Size message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {common.Size & common.Size.$Shape} Size
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): common.Size & common.Size.$Shape;

        /**
         * Decodes a Size message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {common.Size & common.Size.$Shape} Size
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): common.Size & common.Size.$Shape;

        /**
         * Verifies a Size message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a Size message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns Size
         */
        static fromObject(object: { [k: string]: any }): common.Size;

        /**
         * Creates a plain object from a Size message. Also converts values to other types if specified.
         * @param message Size
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: common.Size, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this Size to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for Size
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace Size {

        /** Properties of a Size. */
        interface $Properties {

            /** Size width */
            width?: (number|null);

            /** Size height */
            height?: (number|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a Size. */
        type $Shape = common.Size.$Properties;
    }
}
