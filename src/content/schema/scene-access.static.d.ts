import * as $protobuf from "protobufjs/minimal.js";
import Long = require("long");

/** Namespace album. */
export namespace album {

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

        /** SceneMeta encryptionDataBytes. */
        encryptionDataBytes: Uint8Array;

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

            /** SceneMeta encryptionDataBytes */
            encryptionDataBytes?: (Uint8Array|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a SceneMeta. */
        type $Shape = album.SceneMeta.$Properties;
    }

    /**
     * Properties of a FileTree.
     * @deprecated Use album.FileTree.$Properties instead.
     */
    interface IFileTree extends album.FileTree.$Properties {
    }

    /** Represents a FileTree. */
    class FileTree {

        /**
         * Constructs a new FileTree.
         * @param [properties] Properties to set
         */
        constructor(properties?: album.FileTree.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** FileTree root. */
        root?: (album.FileTreeNode.$Properties|null);

        /**
         * Creates a new FileTree instance using the specified properties.
         * @param [properties] Properties to set
         * @returns FileTree instance
         */
        static create(properties: album.FileTree.$Shape): album.FileTree & album.FileTree.$Shape;
        static create(properties?: album.FileTree.$Properties): album.FileTree;

        /**
         * Encodes the specified FileTree message. Does not implicitly {@link album.FileTree.verify|verify} messages.
         * @param message FileTree message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: album.FileTree.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified FileTree message, length delimited. Does not implicitly {@link album.FileTree.verify|verify} messages.
         * @param message FileTree message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: album.FileTree.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a FileTree message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {album.FileTree & album.FileTree.$Shape} FileTree
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): album.FileTree & album.FileTree.$Shape;

        /**
         * Decodes a FileTree message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {album.FileTree & album.FileTree.$Shape} FileTree
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): album.FileTree & album.FileTree.$Shape;

        /**
         * Verifies a FileTree message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a FileTree message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns FileTree
         */
        static fromObject(object: { [k: string]: any }): album.FileTree;

        /**
         * Creates a plain object from a FileTree message. Also converts values to other types if specified.
         * @param message FileTree
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: album.FileTree, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this FileTree to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for FileTree
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace FileTree {

        /** Properties of a FileTree. */
        interface $Properties {

            /** FileTree root */
            root?: (album.FileTreeNode.$Properties|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a FileTree. */
        type $Shape = album.FileTree.$Properties;
    }

    /**
     * Properties of a FileTreeNode.
     * @deprecated Use album.FileTreeNode.$Properties instead.
     */
    interface IFileTreeNode extends album.FileTreeNode.$Properties {
    }

    /** Represents a FileTreeNode. */
    class FileTreeNode {

        /**
         * Constructs a new FileTreeNode.
         * @param [properties] Properties to set
         */
        constructor(properties?: album.FileTreeNode.$Properties);

        /** Unknown fields preserved while decoding when enabled */
        $unknowns?: Uint8Array[];

        /** FileTreeNode children. */
        children: album.FileTreeNode.$Properties[];

        /** FileTreeNode type. */
        type: album.FileTreeNode.Type;

        /** FileTreeNode name. */
        name: string;

        /** FileTreeNode size. */
        size: (number|Long);

        /**
         * Creates a new FileTreeNode instance using the specified properties.
         * @param [properties] Properties to set
         * @returns FileTreeNode instance
         */
        static create(properties: album.FileTreeNode.$Shape): album.FileTreeNode & album.FileTreeNode.$Shape;
        static create(properties?: album.FileTreeNode.$Properties): album.FileTreeNode;

        /**
         * Encodes the specified FileTreeNode message. Does not implicitly {@link album.FileTreeNode.verify|verify} messages.
         * @param message FileTreeNode message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encode(message: album.FileTreeNode.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Encodes the specified FileTreeNode message, length delimited. Does not implicitly {@link album.FileTreeNode.verify|verify} messages.
         * @param message FileTreeNode message or plain object to encode
         * @param [writer] Writer to encode to
         * @returns Writer
         */
        static encodeDelimited(message: album.FileTreeNode.$Properties, writer?: $protobuf.Writer): $protobuf.Writer;

        /**
         * Decodes a FileTreeNode message from the specified reader or buffer.
         * @param reader Reader or buffer to decode from
         * @param [length] Message length if known beforehand
         * @returns {album.FileTreeNode & album.FileTreeNode.$Shape} FileTreeNode
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): album.FileTreeNode & album.FileTreeNode.$Shape;

        /**
         * Decodes a FileTreeNode message from the specified reader or buffer, length delimited.
         * @param reader Reader or buffer to decode from
         * @returns {album.FileTreeNode & album.FileTreeNode.$Shape} FileTreeNode
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): album.FileTreeNode & album.FileTreeNode.$Shape;

        /**
         * Verifies a FileTreeNode message.
         * @param message Plain object to verify
         * @returns `null` if valid, otherwise the reason why it is not
         */
        static verify(message: { [k: string]: any }): (string|null);

        /**
         * Creates a FileTreeNode message from a plain object. Also converts values to their respective internal types.
         * @param object Plain object
         * @returns FileTreeNode
         */
        static fromObject(object: { [k: string]: any }): album.FileTreeNode;

        /**
         * Creates a plain object from a FileTreeNode message. Also converts values to other types if specified.
         * @param message FileTreeNode
         * @param [options] Conversion options
         * @returns Plain object
         */
        static toObject(message: album.FileTreeNode, options?: $protobuf.IConversionOptions): { [k: string]: any };

        /**
         * Converts this FileTreeNode to JSON.
         * @returns JSON object
         */
        toJSON(): { [k: string]: any };

        /**
         * Gets the type url for FileTreeNode
         * @param [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
         * @returns The type url
         */
        static getTypeUrl(prefix?: string): string;
    }

    namespace FileTreeNode {

        /** Properties of a FileTreeNode. */
        interface $Properties {

            /** FileTreeNode children */
            children?: (album.FileTreeNode.$Properties[]|null);

            /** FileTreeNode type */
            type?: (album.FileTreeNode.Type|null);

            /** FileTreeNode name */
            name?: (string|null);

            /** FileTreeNode size */
            size?: (number|Long|null);

            /** Unknown fields preserved while decoding when enabled */
            $unknowns?: Uint8Array[];
        }

        /** Shape of a FileTreeNode. */
        type $Shape = album.FileTreeNode.$Properties;

        /** Type enum. */
        enum Type {

            /** DIRECTORY value */
            DIRECTORY = 0,

            /** LINK value */
            LINK = 1,

            /** FILE value */
            FILE = 2
        }
    }
}
