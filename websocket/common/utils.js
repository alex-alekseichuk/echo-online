const fs = require('node:fs');

function isPromise(value) {
    return value instanceof Promise || (value !== null && typeof value === 'object' && typeof value.then === 'function');
}

const re_to_snake = /([a-z0-9])([A-Z])/g;
const re_to_snake_non_alphanum = /[^a-zA-Z0-9]+/g;

function toSnake(str) {
    const leadingUnderscores = str.match(/^_+/)?.[0] || '';
    const body = str.slice(leadingUnderscores.length);

    const snake = body
        .replace(re_to_snake, '$1_$2')
        .replace(re_to_snake_non_alphanum, '_')
        .toLowerCase()
        .replace(/^_+/, '')
        .replace(/_+$/, '')
        .replace(/_+/g, '_');

    return leadingUnderscores + snake;
}

const re_to_camel = /[^a-zA-Z0-9]+(.)/g;
const re_to_camel_first = /^[A-Z]/;

function toCamel(str) {
    if (str.length === 1) {
        return str.toLowerCase();
    }

    const leadingUnderscores = str.match(/^_+/)?.[0] || '';
    const body = str.slice(leadingUnderscores.length);

    const camel = body
        .trim()
        .replace(re_to_camel, (_, chr) => chr.toUpperCase())
        .replace(re_to_camel_first, (chr) => chr.toLowerCase());

    return leadingUnderscores + camel;
}

/**
 * Reads a directory recursively and calls the callback for each file.
 * @param {string} path - The path to the directory.
 * @param {readDirSyncCallback} callback - The callback to call for each file.
 * @param {readDirSyncPathCheckCallback} [path_check_callback] - The callback to check the path.
 * @returns {void}
 */
const scan_dir = (path, callback, path_check_callback) => {
    const files = fs.readdirSync(path);

    files.forEach((file) => {
        if (path_check_callback && !path_check_callback(file)) {
            return;
        }

        const file_path = `${path}/${file}`;
        const stat = fs.lstatSync(file_path);

        if (stat.isDirectory()) {
            scan_dir(file_path, callback, path_check_callback);

            return;
        }

        const name = file.replace('.js', '');

        callback(name, file_path);
    });
};

async function delay(timeout_ms) {
    await new Promise((resolve) => setTimeout(resolve, timeout_ms));
}

function deepEqual(a, b) {
    if (a === b) return true;

    if (
        typeof a !== "object" || a === null ||
        typeof b !== "object" || b === null
    ) {
        return false;
    }

    const keysA = Object.keys(a);
    const keysB = Object.keys(b);

    if (keysA.length !== keysB.length) {
        return false;
    }

    for (const key of keysA) {
        if (!Object.hasOwn(b, key)) {
            return false;
        }

        if (!deepEqual(a[key], b[key])) {
            return false;
        }
    }

    return true;
}

function subscribe_generator(subscribe) {
    return async function* (topic, signal) {
        const queue = [];
        let resolveNext;

        const unsubscribe = subscribe(topic, (message) => {
            if (resolveNext) {
                const resolve = resolveNext;
                resolveNext = null;
                resolve({value: message, done: false});
            } else {
                queue.push(message);
            }
        });

        const onAbort = () => {
            if (resolveNext) {
                const resolve = resolveNext;
                resolveNext = null;
                resolve({value: undefined, done: true});
            }
        };

        signal?.addEventListener('abort', onAbort, {once: true});

        try {
            while (true) {
                if (queue.length) {
                    yield queue.shift();
                    continue;
                }

                const result = await new Promise((resolve) => {
                    resolveNext = resolve;
                });

                if (result.done) {
                    return;
                }

                yield result.value;
            }
        } finally {
            signal?.removeEventListener('abort', onAbort);
            unsubscribe();
        }
    }
}

function datetimeStr(d) {
    d = d ?? new Date();
    return `${d.getFullYear()}-${('00' + (d.getMonth() + 1)).slice(-2)}-${('00' + d.getDate()).slice(-2)} ${('00' + d.getHours()).slice(-2)}:${('00' + d.getMinutes()).slice(-2)}:${('00' + d.getSeconds()).slice(-2)}`;
}

module.exports = {
    isPromise,
    toSnake,
    toCamel,
    scan_dir,
    delay,
    deepEqual,
    subscribe_generator,
    datetimeStr,
};
