export type SourceComment = {
  type: "Line" | "Block" | "Shebang";
  value: string;
};

type ReportedComment = SourceComment & { loc: unknown };

type RuleContext = {
  sourceCode: { getAllComments(): ReportedComment[] };
  report(descriptor: { loc: unknown; messageId: string }): void;
};

const allowedDirectives = [
  "eslint-disable",
  "oxlint-disable",
  "@ts-expect-error",
];

export const isAllowedComment = (comment: SourceComment): boolean => {
  if (comment.type === "Shebang") {
    return true;
  }
  if (comment.type === "Block" && comment.value.startsWith("*")) {
    return true;
  }
  const text = comment.value.trimStart();
  return allowedDirectives.some((directive) => text.startsWith(directive));
};

const noComments = {
  meta: {
    type: "suggestion",
    messages: { comment: "Comments are not allowed." },
    schema: [],
  },
  create(context: RuleContext) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (!isAllowedComment(comment)) {
            context.report({ loc: comment.loc, messageId: "comment" });
          }
        }
      },
    };
  },
};

export default {
  meta: { name: "local" },
  rules: { "no-comments": noComments },
};
