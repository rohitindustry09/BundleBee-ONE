import { redirect } from "react-router";

/** This page moved: offers and templates now live in one place. */
export const loader = () => redirect("/app/offers?type=bundle");
