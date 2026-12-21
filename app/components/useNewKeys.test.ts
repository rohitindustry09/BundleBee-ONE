import { renderHook } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { useNewKeys } from "./useNewKeys";

describe("useNewKeys", () => {
  test("marks nothing as new on the first look, because everything shown was already there", () => {
    const { result } = renderHook(({ keys }) => useNewKeys(keys), { initialProps: { keys: ["a", "b"] } });
    expect([...result.current]).toEqual([]);
  });

  test("marks a key that appears later as new", () => {
    const { result, rerender } = renderHook(({ keys }) => useNewKeys(keys), { initialProps: { keys: ["a", "b"] } });
    rerender({ keys: ["c", "a", "b"] });
    expect([...result.current]).toEqual(["c"]);
  });

  test("marks every key that arrived together, and only those", () => {
    const { result, rerender } = renderHook(({ keys }) => useNewKeys(keys), { initialProps: { keys: ["a"] } });
    rerender({ keys: ["c", "b", "a"] });
    expect([...result.current].sort()).toEqual(["b", "c"]);
  });

  test("does not mark the same keys again when nothing changed", () => {
    const { result, rerender } = renderHook(({ keys }) => useNewKeys(keys), { initialProps: { keys: ["a"] } });
    rerender({ keys: ["b", "a"] });
    rerender({ keys: ["b", "a"] });
    expect([...result.current]).toEqual(["b"]);
  });

  test("does not call a key new again once it has left and come back", () => {
    const { result, rerender } = renderHook(({ keys }) => useNewKeys(keys), { initialProps: { keys: ["a", "b"] } });
    rerender({ keys: ["a"] });
    rerender({ keys: ["b", "a"] });
    expect([...result.current]).toEqual([]);
  });
});
