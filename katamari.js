(() => {
    const STYLE_ID = "katamari-easter-egg-styles";
    let active = false;
    let rafId = null;
    let originalMainHTML = null;

    function injectStyles() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = `
            .katamari-trigger {
                background: none;
                border: none;
                padding: 0;
                cursor: pointer;
            }
            .katamari-trigger:hover {
                background: transparent;
            }
            .katamari-trigger svg,
            .katamari-trigger img {
                display: block;
                transition: transform 0.25s ease;
            }
            .katamari-trigger:hover svg,
            .katamari-trigger:hover img {
                transform: rotate(25deg) scale(1.1);
            }
            .katamari-word {
                display: inline-block;
            }
            #katamari-webgl-canvas {
                position: fixed;
                inset: 0;
                width: 100vw;
                height: 100vh;
                z-index: 9998;
                pointer-events: none;
            }
            #katamari-ball-2d {
                position: absolute;
                top: 0;
                left: 0;
                border-radius: 50%;
                pointer-events: none;
                z-index: 9998;
                box-shadow:
                    inset -8px -8px 18px rgba(0, 0, 0, 0.35),
                    inset 6px 6px 14px rgba(255, 255, 255, 0.35),
                    0 10px 24px rgba(0, 0, 0, 0.28);
                background:
                    radial-gradient(circle at 30% 30%, #ffe45e 0%, #7ad65c 45%, #2d9c5a 80%, #1b5e3a 100%);
            }
            #katamari-hud {
                position: fixed;
                top: 66px;
                left: 50%;
                transform: translateX(-50%);
                z-index: 10000;
                display: flex;
                align-items: center;
                gap: 12px;
                padding: 8px 14px;
                border-radius: 999px;
                background: #282828;
                color: #ffffff;
                font-family: "Helvetica Neue", Helvetica, Arial, sans-serif;
                font-size: 13px;
                white-space: nowrap;
                box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
            }
            #katamari-hud button {
                border: 1px solid rgba(255, 255, 255, 0.35);
                background: transparent;
                color: #ffffff;
                border-radius: 999px;
                padding: 4px 10px;
                font-size: 12px;
                cursor: pointer;
            }
            #katamari-hud button:hover {
                background: #ffffff;
                color: #282828;
            }
            #katamari-hud .hint {
                opacity: 0.75;
                font-size: 11px;
            }
        `;
        document.head.appendChild(style);
    }

    function splitTextIntoWords(root) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                if (!node.nodeValue || !node.nodeValue.trim()) {
                    return NodeFilter.FILTER_REJECT;
                }
                const parent = node.parentElement;
                if (!parent) return NodeFilter.FILTER_REJECT;
                const tag = parent.tagName;
                if (
                    tag === "SCRIPT" ||
                    tag === "STYLE" ||
                    tag === "SVG" ||
                    parent.closest("header")
                ) {
                    return NodeFilter.FILTER_REJECT;
                }
                return NodeFilter.FILTER_ACCEPT;
            },
        });

        const textNodes = [];
        while (walker.nextNode()) {
            textNodes.push(walker.currentNode);
        }

        for (const textNode of textNodes) {
            const parts = textNode.nodeValue.split(/(\s+)/);
            const frag = document.createDocumentFragment();
            for (const part of parts) {
                if (!part) continue;
                if (/^\s+$/.test(part)) {
                    frag.appendChild(document.createTextNode(part));
                } else {
                    const span = document.createElement("span");
                    span.className = "katamari-word";
                    span.textContent = part;
                    frag.appendChild(span);
                }
            }
            textNode.parentNode.replaceChild(frag, textNode);
        }
    }

    function collectTargets(main) {
        const selectors = "img, mark, .katamari-word";
        const elements = Array.from(main.querySelectorAll(selectors)).filter(
            (el) => {
                if (el.closest("header")) return false;
                if (el.tagName === "MARK" && el.querySelector(".katamari-word")) {
                    return false;
                }
                const rect = el.getBoundingClientRect();
                return rect.width > 0 && rect.height > 0;
            }
        );

        return elements.map((el) => {
            const rect = el.getBoundingClientRect();
            const docX = rect.left + window.scrollX;
            const docY = rect.top + window.scrollY;
            const isImg = el.tagName === "IMG";
            const size = isImg
                ? Math.max(rect.width, rect.height) * 0.35
                : Math.hypot(rect.width, rect.height) * 0.45;
            return {
                el,
                cx: docX + rect.width / 2,
                cy: docY + rect.height / 2,
                w: rect.width,
                h: rect.height,
                size,
                isImg,
                isHeading: Boolean(el.closest("h1, h2")),
                isBold: Boolean(el.closest("h1, h2, b")),
                isLink: Boolean(el.closest("a")),
                isMark: Boolean(el.closest("mark")),
                text: isImg ? "" : el.textContent.trim(),
                collected: false,
            };
        });
    }

    function makeImageCanvasTexture(THREE, imgEl) {
        const maxSide = 256;
        const natW = imgEl.naturalWidth || imgEl.width || 128;
        const natH = imgEl.naturalHeight || imgEl.height || 128;
        const scale = Math.min(1, maxSide / Math.max(natW, natH));
        const c = document.createElement("canvas");
        c.width = Math.max(8, Math.round(natW * scale));
        c.height = Math.max(8, Math.round(natH * scale));
        const ctx = c.getContext("2d");
        ctx.drawImage(imgEl, 0, 0, c.width, c.height);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return { tex, aspect: c.width / c.height };
    }

    function makeTextCanvasTexture(THREE, target) {
        const c = document.createElement("canvas");
        const ctx = c.getContext("2d");
        const fontSize = target.isHeading ? 36 : 26;
        const weight = target.isBold ? "700" : "400";
        const font = `${weight} ${fontSize}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
        ctx.font = font;
        const metrics = ctx.measureText(target.text);
        const padX = 10;
        const padY = 8;
        c.width = Math.max(8, Math.ceil(metrics.width + padX * 2));
        c.height = Math.max(8, Math.ceil(fontSize * 1.25 + padY * 2));

        ctx.font = font;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        if (target.isMark) {
            ctx.fillStyle = "#282828";
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.fillStyle = "#ffffff";
        } else {
            ctx.fillStyle = target.isLink ? "#1a0dab" : "#282828";
        }
        ctx.fillText(target.text, c.width / 2, c.height / 2);

        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return { tex, aspect: c.width / c.height };
    }

    async function initKatamari3D() {
        try {
            const [THREE, { OBJLoader }] = await Promise.all([
                import("https://esm.sh/three@0.160.0"),
                import("https://esm.sh/three@0.160.0/examples/jsm/loaders/OBJLoader.js"),
            ]);

            if (!active) return null;

            const canvas = document.createElement("canvas");
            canvas.id = "katamari-webgl-canvas";
            document.body.appendChild(canvas);

            const renderer = new THREE.WebGLRenderer({
                canvas,
                alpha: true,
                antialias: true,
            });
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            renderer.setSize(window.innerWidth, window.innerHeight, false);

            const scene = new THREE.Scene();
            const camera = new THREE.OrthographicCamera(
                0,
                window.innerWidth,
                0,
                -window.innerHeight,
                -2000,
                2000
            );
            camera.position.z = 500;

            scene.add(new THREE.AmbientLight(0xffffff, 1.3));
            const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
            keyLight.position.set(1, 1.4, 2);
            scene.add(keyLight);
            const rimLight = new THREE.DirectionalLight(0xffffff, 0.45);
            rimLight.position.set(-1, -1, 1);
            scene.add(rimLight);

            const texture = await new Promise((resolve, reject) => {
                new THREE.TextureLoader().load(
                    "/assets/katamari/core_01.png",
                    resolve,
                    undefined,
                    reject
                );
            });
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.magFilter = THREE.NearestFilter;

            const obj = await new Promise((resolve, reject) => {
                new OBJLoader().load(
                    "/assets/katamari/core_01.obj",
                    resolve,
                    undefined,
                    reject
                );
            });

            if (!active) {
                renderer.dispose();
                canvas.remove();
                return null;
            }

            const coreMaterial = new THREE.MeshStandardMaterial({
                map: texture,
                roughness: 0.5,
                metalness: 0.05,
            });

            obj.traverse((child) => {
                if (child.isMesh) {
                    child.material = coreMaterial;
                }
            });

            // Normalize model to unit radius centered at origin
            const box = new THREE.Box3().setFromObject(obj);
            const center = new THREE.Vector3();
            const size = new THREE.Vector3();
            box.getCenter(center);
            box.getSize(size);
            const maxDim = Math.max(size.x, size.y, size.z) || 1;
            const normScale = 2.0 / maxDim;

            const ballGroup = new THREE.Group();
            const pivot = new THREE.Group();
            obj.position.copy(center).multiplyScalar(-normScale);
            obj.scale.setScalar(normScale);
            pivot.add(obj);
            ballGroup.add(pivot);
            scene.add(ballGroup);

            const onResize = () => {
                renderer.setSize(window.innerWidth, window.innerHeight, false);
                camera.right = window.innerWidth;
                camera.bottom = -window.innerHeight;
                camera.updateProjectionMatrix();
            };
            window.addEventListener("resize", onResize);

            const rollAxis = new THREE.Vector3();
            const deltaQuat = new THREE.Quaternion();
            const invQuat = new THREE.Quaternion();
            const attachedTextMeshes = [];
            const attachedImageMeshes = [];

            return {
                attachTarget(target, ballX, ballY, radius) {
                    const dx = (target.cx - ballX) / radius;
                    const dy = -(target.cy - ballY) / radius;
                    const localDir = new THREE.Vector3(dx, dy, 0.35).normalize();
                    invQuat.copy(pivot.quaternion).invert();
                    localDir.applyQuaternion(invQuat);

                    // Images sit slightly higher so they don't clip into core bumps
                    const surfaceDist = target.isImg ? 1.14 : 1.04;
                    const attachPos = localDir.clone().multiplyScalar(surfaceDist);
                    const lookTarget = localDir.clone().multiplyScalar(2.0);

                    const created = target.isImg
                        ? makeImageCanvasTexture(THREE, target.el)
                        : makeTextCanvasTexture(THREE, target);
                    const tex = created.tex;
                    const aspect = created.aspect;

                    const planeH = target.isImg
                        ? Math.max(0.55, Math.min(0.95, target.h / radius))
                        : Math.max(0.22, Math.min(0.65, target.h / radius));
                    const planeW = target.isImg
                        ? Math.min(1.25, planeH * aspect)
                        : Math.min(1.1, planeH * aspect);
                    const geo = new THREE.PlaneGeometry(planeW, planeH);
                    const mat = new THREE.MeshBasicMaterial({
                        map: tex,
                        transparent: true,
                        side: THREE.DoubleSide,
                        alphaTest: target.isImg ? 0 : 0.05,
                    });

                    const mesh = new THREE.Mesh(geo, mat);
                    mesh.position.copy(attachPos);
                    mesh.lookAt(lookTarget);
                    mesh.rotateZ((Math.random() - 0.5) * 0.5);

                    if (target.isImg) {
                        pivot.add(mesh);
                        attachedImageMeshes.push(mesh);
                    } else {
                        // Cap text meshes to keep draw calls light, never eject images
                        if (attachedTextMeshes.length >= 100) {
                            const oldest = attachedTextMeshes.shift();
                            pivot.remove(oldest);
                            oldest.geometry.dispose();
                            oldest.material.map.dispose();
                            oldest.material.dispose();
                        }
                        pivot.add(mesh);
                        attachedTextMeshes.push(mesh);
                    }
                },
                update(x, y, vx, vy, dt, radius) {
                    const viewX = x - window.scrollX;
                    const viewY = -(y - window.scrollY);
                    ballGroup.position.set(viewX, viewY, 0);
                    ballGroup.scale.setScalar(radius);

                    const speed = Math.hypot(vx, vy);
                    if (speed > 0.5) {
                        // Camera looks from +Z toward the page (-Z):
                        // Moving right (+vx) rolls around +Y; moving down (+vy) rolls around +X.
                        rollAxis.set(vy, vx, 0).normalize();
                        const angle = (speed * dt) / radius;
                        deltaQuat.setFromAxisAngle(rollAxis, angle);
                        pivot.quaternion.premultiply(deltaQuat);
                    }
                    renderer.render(scene, camera);
                },
                dispose() {
                    window.removeEventListener("resize", onResize);
                    for (const m of [...attachedTextMeshes, ...attachedImageMeshes]) {
                        m.geometry.dispose();
                        m.material.map.dispose();
                        m.material.dispose();
                    }
                    renderer.dispose();
                    coreMaterial.dispose();
                    texture.dispose();
                    canvas.remove();
                },
            };
        } catch (err) {
            console.warn("Katamari 3D fallback to 2D:", err);
            return null;
        }
    }

    function startKatamari(triggerEl) {
        if (active) return;
        active = true;
        injectStyles();

        const main = document.querySelector("main.container");
        if (!main) return;
        originalMainHTML = main.innerHTML;

        splitTextIntoWords(main);
        const targets = collectTargets(main);

        const triggerRect = triggerEl
            ? triggerEl.getBoundingClientRect()
            : { left: window.innerWidth / 2, top: 120, width: 24, height: 24 };

        const hud = document.createElement("div");
        hud.id = "katamari-hud";
        const header = document.querySelector(".site-header");
        if (header) {
            hud.style.top = `${Math.round(header.getBoundingClientRect().bottom + 6)}px`;
        }
        hud.innerHTML = `
            <span id="katamari-size">5.6 cm</span>
            <span id="katamari-count">0 / ${targets.length}</span>
            <span class="hint">WASD / Arrows / Drag</span>
            <button type="button" id="katamari-reset">Reset (Esc)</button>
        `;
        document.body.appendChild(hud);

        const sizeEl = hud.querySelector("#katamari-size");
        const countEl = hud.querySelector("#katamari-count");
        hud.querySelector("#katamari-reset").addEventListener("click", stopKatamari);

        const state = {
            x: triggerRect.left + triggerRect.width / 2 + window.scrollX,
            y: triggerRect.top + triggerRect.height / 2 + window.scrollY + 80,
            vx: 0,
            vy: 0,
            radius: 28,
            angle: 0,
            collectedCount: 0,
            keys: new Set(),
            pointerDown: false,
            pointerX: 0,
            pointerY: 0,
        };

        let renderer3D = null;
        let fallbackBall = document.createElement("div");
        fallbackBall.id = "katamari-ball-2d";
        document.body.appendChild(fallbackBall);

        initKatamari3D().then((ctx) => {
            if (active && ctx) {
                renderer3D = ctx;
                if (fallbackBall) {
                    fallbackBall.remove();
                    fallbackBall = null;
                }
            } else if (ctx) {
                ctx.dispose();
            }
        });

        const onKeyDown = (e) => {
            if (e.key === "Escape") {
                stopKatamari();
                return;
            }
            if (
                [
                    "ArrowUp",
                    "ArrowDown",
                    "ArrowLeft",
                    "ArrowRight",
                    "w",
                    "a",
                    "s",
                    "d",
                    "W",
                    "A",
                    "S",
                    "D",
                ].includes(e.key)
            ) {
                e.preventDefault();
                state.keys.add(e.key.toLowerCase());
            }
        };

        const onKeyUp = (e) => {
            state.keys.delete(e.key.toLowerCase());
        };

        const onPointerDown = (e) => {
            if (e.target.closest("#katamari-hud")) return;
            state.pointerDown = true;
            state.pointerX = e.clientX;
            state.pointerY = e.clientY;
        };

        const onPointerMove = (e) => {
            if (!state.pointerDown) return;
            state.pointerX = e.clientX;
            state.pointerY = e.clientY;
        };

        const onPointerUp = () => {
            state.pointerDown = false;
        };

        window.addEventListener("keydown", onKeyDown);
        window.addEventListener("keyup", onKeyUp);
        window.addEventListener("pointerdown", onPointerDown);
        window.addEventListener("pointermove", onPointerMove);
        window.addEventListener("pointerup", onPointerUp);

        window._katamariCleanup = () => {
            window.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("pointerdown", onPointerDown);
            window.removeEventListener("pointermove", onPointerMove);
            window.removeEventListener("pointerup", onPointerUp);
            if (renderer3D) renderer3D.dispose();
            if (fallbackBall) fallbackBall.remove();
        };

        function collectTarget(target) {
            target.el.style.visibility = "hidden";
            target.el.style.pointerEvents = "none";

            if (target.isMark) {
                const mark = target.el.closest("mark");
                if (mark) {
                    const remaining = Array.from(
                        mark.querySelectorAll(".katamari-word")
                    ).some((w) => w.style.visibility !== "hidden");
                    if (!remaining) {
                        mark.style.visibility = "hidden";
                    }
                }
            }

            if (renderer3D) {
                renderer3D.attachTarget(target, state.x, state.y, state.radius);
            }

            state.collectedCount++;
            const areaGain = Math.min(45, Math.sqrt(target.w * target.h) * 0.45);
            state.radius = Math.min(160, Math.hypot(state.radius, Math.sqrt(areaGain)));

            sizeEl.textContent = `${(state.radius * 0.2).toFixed(1)} cm`;
            countEl.textContent = `${state.collectedCount} / ${targets.length}`;
        }

        let lastTime = performance.now();

        function tick(now) {
            if (!active) return;
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;

            const accel = 900 + state.radius * 3.5;
            let ax = 0;
            let ay = 0;

            if (state.keys.has("arrowleft") || state.keys.has("a")) ax -= 1;
            if (state.keys.has("arrowright") || state.keys.has("d")) ax += 1;
            if (state.keys.has("arrowup") || state.keys.has("w")) ay -= 1;
            if (state.keys.has("arrowdown") || state.keys.has("s")) ay += 1;

            if (state.pointerDown) {
                const targetDocX = state.pointerX + window.scrollX;
                const targetDocY = state.pointerY + window.scrollY;
                const dx = targetDocX - state.x;
                const dy = targetDocY - state.y;
                const dist = Math.hypot(dx, dy);
                if (dist > 8) {
                    ax = dx / dist;
                    ay = dy / dist;
                }
            }

            if (ax !== 0 && ay !== 0 && !state.pointerDown) {
                const inv = 1 / Math.SQRT2;
                ax *= inv;
                ay *= inv;
            }

            state.vx += ax * accel * dt;
            state.vy += ay * accel * dt;

            const damping = Math.min(0.55, 0.28 + (state.radius - 28) * 0.0015);
            const friction = Math.pow(damping, dt);
            state.vx *= friction;
            state.vy *= friction;

            state.x += state.vx * dt;
            state.y += state.vy * dt;

            const docWidth = Math.max(
                document.documentElement.scrollWidth,
                window.innerWidth
            );
            const docHeight = Math.max(
                document.documentElement.scrollHeight,
                window.innerHeight
            );

            if (state.x < state.radius) {
                state.x = state.radius;
                state.vx *= -0.55;
            } else if (state.x > docWidth - state.radius) {
                state.x = docWidth - state.radius;
                state.vx *= -0.55;
            }

            if (state.y < state.radius) {
                state.y = state.radius;
                state.vy *= -0.55;
            } else if (state.y > docHeight - state.radius) {
                state.y = docHeight - state.radius;
                state.vy *= -0.55;
            }

            const speed = Math.hypot(state.vx, state.vy);
            if (speed > 1) {
                const dir = state.vx >= 0 ? 1 : -1;
                state.angle += (dir * speed * dt) / state.radius;
            }

            const viewY = state.y - window.scrollY;
            const margin = window.innerHeight * 0.28;
            if (viewY > window.innerHeight - margin) {
                window.scrollBy(0, viewY - (window.innerHeight - margin));
            } else if (viewY < margin && window.scrollY > 0) {
                window.scrollBy(0, viewY - margin);
            }

            const pickupLimit = state.radius * 1.45;
            for (const t of targets) {
                if (t.collected) continue;
                if (t.size > pickupLimit) continue;
                const dist = Math.hypot(t.cx - state.x, t.cy - state.y);
                if (dist < state.radius + Math.min(t.w, t.h) * 0.35) {
                    t.collected = true;
                    collectTarget(t);
                }
            }

            if (renderer3D) {
                renderer3D.update(state.x, state.y, state.vx, state.vy, dt, state.radius);
            } else if (fallbackBall) {
                const d = state.radius * 2;
                fallbackBall.style.width = `${d}px`;
                fallbackBall.style.height = `${d}px`;
                fallbackBall.style.transform = `translate3d(${state.x - state.radius}px, ${state.y - state.radius}px, 0) rotate(${state.angle}rad)`;
            }

            rafId = requestAnimationFrame(tick);
        }

        rafId = requestAnimationFrame(tick);
    }

    function stopKatamari() {
        if (!active) return;
        active = false;
        if (rafId) cancelAnimationFrame(rafId);

        if (window._katamariCleanup) {
            window._katamariCleanup();
            window._katamariCleanup = null;
        }
        const hud = document.getElementById("katamari-hud");
        if (hud) hud.remove();

        const main = document.querySelector("main.container");
        if (main && originalMainHTML !== null) {
            main.innerHTML = originalMainHTML;
            bindTriggers();
        }
        originalMainHTML = null;
    }

    function bindTriggers() {
        injectStyles();
        document.querySelectorAll("[data-katamari-trigger]").forEach((el) => {
            el.addEventListener("click", (e) => {
                e.preventDefault();
                startKatamari(el);
            });
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", bindTriggers);
    } else {
        bindTriggers();
    }
})();
