import * as React from "react";
import { ShowdownExtension } from "showdown";
import MarkdownView from "react-showdown";
import { Checkbox } from "@/components/ui/checkbox";
import _sanitizeHtml from "sanitize-html";
import { useStaticRef } from "../../hooks/use-static-ref";
import {
  parseTemplateAttributes,
  Attribute,
} from "../../utilities/attribute-parser";
import { NoteLink } from "./note-link";
import { SharableImage } from "./sharable-image";
import { ChatMessageButton } from "./chat-message-button";
import { randomHash } from "../../utilities/random-hash";
import { processUserStyleSheet } from "../../utilities/process-user-style-sheet";
import { useUserStyleSheet } from "../../hooks/use-user-style-sheet";

/** Rendered for task list items (`- [x]`), which can't be toggled yet. */
const ReadOnlyCheckbox = (props: { isChecked?: string }) => (
  <Checkbox
    checked={props.isChecked === "true"}
    tabIndex={-1}
    aria-readonly
    className="pointer-events-none mr-1 inline-flex align-middle"
  />
);

/** Paragraphs render as `div`, as notes may place block elements (macros, images) inside them. */
const Paragraph = (props: { children?: React.ReactNode }) => (
  <div className="note-paragraph">{props.children}</div>
);

const components = {
  Image: SharableImage,
  ChatMessage: ChatMessageButton,
  ChatMacro: ChatMessageButton,
  Link: NoteLink,
  Checkbox: ReadOnlyCheckbox,
  p: Paragraph,
};

const allowedTags = [
  "a",
  "div",
  "p",
  "blockquote",
  "span",
  "em",
  "strong",
  "del",
  "pre",
  "code",
  "h1",
  "h2",
  "h3",
  "h4",
  "table",
  "thead",
  "tbody",
  "tr",
  "td",
  "th",
  "ul",
  "ol",
  "li",
  "hr",
  "img",
  ...Object.keys(components),
];

type Template = { content: string; variables: Map<string, Attribute> };
type TemplateMap = Map<string, Template>;

const transformTemplateExtension = (
  templateMap: TemplateMap,
): ShowdownExtension => ({
  type: "lang",
  filter: (text) => {
    let finalText = "";
    let startTagMatch: null | RegExpExecArray;

    const START_TAG = /(<Template(?:[^>]*)>)/;
    const END_TAG = "</Template>";

    while ((startTagMatch = START_TAG.exec(text)) !== null) {
      const endTagIndex = text.indexOf(END_TAG);
      if (endTagIndex === -1) {
        break;
      }

      const matchStringLength = startTagMatch[0].length;
      const rawTemplateAttributes = startTagMatch[1];
      const templateAttributes = parseTemplateAttributes(rawTemplateAttributes);
      if (templateAttributes) {
        const templateContents = text.substring(
          startTagMatch.index + matchStringLength,
          endTagIndex,
        );
        templateMap.set(templateAttributes.id.value.value, {
          content: templateContents.replace(/^\s*/gm, ""),
          variables: templateAttributes.variables,
        });
      }

      finalText = finalText + text.substring(0, startTagMatch.index);
      text = text.substr(endTagIndex + END_TAG.length);
    }
    finalText = finalText + text;
    return finalText;
  },
});

/** Splits `<style>` blocks off the markdown; their CSS is applied separately. */
const extractStyleBlocks = (text: string) => {
  const styleBlocks: Array<string> = [];
  let markdown = "";
  let startTagMatch: null | RegExpExecArray;

  const START_TAG = /(<style(?:[^>]*)>)/;
  const END_TAG = "</style>";

  while ((startTagMatch = START_TAG.exec(text)) !== null) {
    const endTagIndex = text.indexOf(END_TAG);
    if (endTagIndex === -1) {
      break;
    }
    markdown += text.substring(0, startTagMatch.index);
    styleBlocks.push(
      text.substring(
        startTagMatch.index + startTagMatch[1].length,
        endTagIndex,
      ),
    );
    text = text.substring(endTagIndex + END_TAG.length);
  }
  markdown += text;
  return { markdown, styleBlocks };
};

const sanitizeHtml = (html: string) =>
  _sanitizeHtml(html, {
    allowedTags,
    allowedAttributes: {
      Image: ["id"],
      ChatMacro: ["message", "templateId", "var-*"],
      // alias for ChatMessage
      ChatMessage: ["message", "templateId", "var-*"],
      Link: ["id"],
      Checkbox: ["isChecked"],
      div: ["style", "class"],
      span: ["style", "class"],
      a: ["target", "rel", "href", "id", "class"],
      img: ["src", "title", "class"],
    },
    nonTextTags: ["script", "textarea", "option", "noscript"],
    allowedSchemes: ["http", "https"],
    allowedSchemesAppliedToAttributes: ["href"],
    selfClosing: ["Image", "input"],
    parser: {
      lowerCaseTags: false,
      lowerCaseAttributeNames: false,
    },
    transformTags: {
      a: (_, attribs) => {
        if (attribs.href && /^https?:\/\//.test(attribs.href)) {
          return {
            tagName: "a",
            attribs: {
              ...attribs,
              href: attribs.href,
              target: "_BLANK",
              rel: "noopener",
            },
          };
        }
        return {
          tagName: "Link",
          attribs: {
            id: attribs.href || "",
          } as { [key: string]: string },
        };
      },
      input: (name, attribs) => {
        if (attribs.type === "checkbox") {
          return {
            tagName: "Checkbox",
            attribs: {
              isChecked: attribs.checked !== undefined ? "true" : "",
            } as { [key: string]: string },
          };
        } else {
          return {
            tagName: "input",
            attribs: {
              ...attribs,
            } as { [key: string]: string },
          };
        }
      },
    },
  });

export const TemplateContext = React.createContext<TemplateMap>(new Map());

export const HtmlContainer = React.memo(
  (props: { markdown: string; scopeHash?: string }) => {
    const templateMap: TemplateMap = useStaticRef(() => new Map());

    const scope = React.useMemo(
      () => props.scopeHash ?? randomHash(),
      [props.scopeHash],
    );
    const { markdown, styleBlocks } = React.useMemo(
      () => extractStyleBlocks(props.markdown),
      [props.markdown],
    );
    const styleSheet = useUserStyleSheet(scope);

    React.useEffect(() => {
      let isCurrent = true;
      const processStyleSheet = processUserStyleSheet({
        selectorScope: `[data-css-scope-hash="${scope}"]`,
      });
      Promise.all(styleBlocks.map(processStyleSheet))
        .then((rules) => {
          if (isCurrent) {
            styleSheet.setRules(rules.flat());
          }
        })
        .catch(console.error);
      return () => {
        isCurrent = false;
      };
    }, [styleBlocks, scope, styleSheet]);

    return (
      <TemplateContext.Provider value={templateMap}>
        <div className={`note-content ${scope}`} data-css-scope-hash={scope}>
          <MarkdownView
            sanitizeHtml={sanitizeHtml}
            markdown={markdown}
            extensions={[transformTemplateExtension(templateMap)]}
            components={components}
            options={{
              simpleLineBreaks: true,
              tables: true,
              tasklists: true,
              strikethrough: true,
            }}
          />
        </div>
      </TemplateContext.Provider>
    );
  },
);
