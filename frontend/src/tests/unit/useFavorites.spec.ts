// frontend/src/tests/unit/useFavorites.spec.ts
import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useFavorites } from "@/hooks/useFavorites";

// ------------------------------------------------------------------
// Firebase auth をモック（useFavorites が参照するパスに合わせる）
// ------------------------------------------------------------------
type GetIdToken = () => Promise<string>;
type CurrentUser = { getIdToken: GetIdToken };

const getIdTokenMock = vi.fn<() => Promise<string>>(); // ← 関数型1つ！
const authMock: { currentUser: CurrentUser | null } = {
  currentUser: null,
};

vi.mock("@/lib/firebaseClient", () => ({
  auth: authMock,
}));

// ------------------------------------------------------------------
// fetch をモック（ケースごとに差し替え）
// ------------------------------------------------------------------
const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

describe("useFavorites", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.currentUser = null;
  });

  it("一覧取得: currentUser=null なら何もしない（トークン早期 return 分岐）", async () => {
    // 未ログインのまま
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ items: [] }), { status: 200 })
    );

    const { result } = renderHook(() => useFavorites());
    // 早期 return なので fetch は呼ばれても favorites は空のまま
    expect(result.current.loading).toBe(false);
    expect(result.current.favorites).toEqual([]);
  });

  it("一覧取得: res.ok=false（500）でも例外せず favorites=[] のまま（エラーハンドリング）", async () => {
    authMock.currentUser = { getIdToken: getIdTokenMock };
    getIdTokenMock.mockResolvedValue("token-xxx");
    fetchMock.mockResolvedValue(new Response("server error", { status: 500 }));

    const { result } = renderHook(() => useFavorites());
    expect(result.current.loading).toBe(false);
    expect(result.current.favorites).toEqual([]);
  });

  it("一覧取得: fetch が例外を投げても落ちない（try/catch 分岐）", async () => {
    authMock.currentUser = { getIdToken: getIdTokenMock };
    getIdTokenMock.mockResolvedValue("token-xxx");
    fetchMock.mockRejectedValue(new Error("network"));

    const { result } = renderHook(() => useFavorites());
    expect(result.current.loading).toBe(false);
    expect(result.current.favorites).toEqual([]);
  });

  it("addFavorite: res.ok=false なら favorites に追加されない（分岐）", async () => {
    authMock.currentUser = { getIdToken: getIdTokenMock };
    getIdTokenMock.mockResolvedValue("token-xxx");

    // 初回一覧 OK -> 空
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [] }), { status: 200 })
    );
    // addFavorite は 400（失敗）
    fetchMock.mockResolvedValueOnce(new Response("bad request", { status: 400 }));

    const { result } = renderHook(() => useFavorites());
    await act(async () => {
      await result.current.addFavorite("S1");
    });
    expect(result.current.favorites).toEqual([]); // 追加されない
  });

  it("removeFavorite: res.ok=false なら favorites から削除されない（分岐）", async () => {
    authMock.currentUser = { getIdToken: getIdTokenMock };
    getIdTokenMock.mockResolvedValue("token-xxx");

    // 初回一覧 OK -> S1 が1件
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [{ shelter_id: "S1" }] }), {
        status: 200,
      })
    );
    // remove は 500（失敗）
    fetchMock.mockResolvedValueOnce(new Response("server error", { status: 500 }));

    const { result } = renderHook(() => useFavorites());
    await act(async () => {
      await result.current.removeFavorite("S1");
    });
    // 失敗なので残っている
    expect(result.current.favorites).toEqual(["S1"]);
  });

  it("isFavorite: true/false の両分岐を網羅", async () => {
    authMock.currentUser = { getIdToken: getIdTokenMock };
    getIdTokenMock.mockResolvedValue("token-xxx");

    // 初回一覧 OK -> S1 のみ
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [{ shelter_id: "S1" }] }), {
        status: 200,
      })
    );

    const { result } = renderHook(() => useFavorites());
    expect(result.current.isFavorite("S1")).toBe(true);
    expect(result.current.isFavorite("S2")).toBe(false);
  });
});
