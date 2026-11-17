var nativeFetch = window.fetch ? window.fetch.bind(window) : null;
var ADD_TO_CART_FORM = /\/cart\/add(\.js)?(\?|$)/;
var CART_CHANGE = /\/cart\/(add|change|update|clear)(\.js)?(\?|$)/;
var REF = "_bb";
var GROUP = "_bb_group";
