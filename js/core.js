// Constantes et utilitaires partagés

const $ = id => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d'), vid = $('vid');
const W = cv.width, H = cv.height;
const NW = 14;                       // 14 touches blanches = 2 octaves
const WHITE = [0,2,4,5,7,9,11];
const BLACK_AFTER = {0:1, 1:3, 3:6, 4:8, 5:10}; // indice blanche -> demi-ton noir
const NAMES = ['Do','Do#','Ré','Ré#','Mi','Fa','Fa#','Sol','Sol#','La','La#','Si'];
const TIPS = [4,8,12,16,20];
