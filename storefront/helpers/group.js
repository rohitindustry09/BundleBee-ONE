/** A tag shared by lines added together ("id-size"), so the cart can show them as one block. */
function newGroup(size) {
  try { window.localStorage.setItem("bb_g", "1"); } catch (e) {}
  return Math.random().toString(36).slice(2, 8) + "-" + size;
}
function withGroup(item, gid) {
  (item.properties = item.properties || {})[GROUP] = gid;
  return item;
}
/** Puts the tag on the theme's own product line too, through its form for a moment. */
function tagThemeForm(gid) {
  var field = themeFields("id")[0];
  if (!field) return;
  var input = document.createElement("input");
  input.type = "hidden";
  input.name = "properties[" + GROUP + "]";
  input.value = gid;
  field.form.appendChild(input);
  window.setTimeout(function () { input.remove(); }, 1500);
}
