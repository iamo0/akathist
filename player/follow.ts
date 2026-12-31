export interface Follow {
  following: boolean;
  visible: boolean;
}

export type FollowEvent =
  | { type: "scrolled" }
  | { type: "jumped" }
  | { type: "visibility"; visible: boolean }
  | { type: "returned"; visible: boolean };

export const startFollowing: Follow = { following: true, visible: true };

export function follow(state: Follow, event: FollowEvent): Follow {
  switch (event.type) {
    case "scrolled":
      return { ...state, following: false };
    case "jumped":
      return { following: true, visible: true };
    case "visibility":
      return { ...state, visible: event.visible };
    case "returned":
      return {
        following: state.following && event.visible,
        visible: event.visible,
      };
  }
}

export function showsJump({ following, visible }: Follow): boolean {
  return !following && !visible;
}
