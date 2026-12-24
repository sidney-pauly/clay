/** CSS color string, e.g. "rgba(255,0,0,0.5)". Alpha is normalised to 0..1. */
export type RgbaString = `rgba(${number},${number},${number},${number})`;

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** [top_left, top_right, bottom_right, bottom_left] */
export type CornerRadii = Float32Array;

/** [top, right, bottom, left, between_children] */
export type BorderWidth = Uint16Array;

/** [font_id, font_size, line_height, letter_spacing] */
export type TextFormat = Uint16Array;

/** [color_changed, config_changed, bounding_box_changed] encoded as 0 | 1 (length 3) */
export type ChangeFlags = Uint8Array;


export interface RectangleConfig {
  color: RgbaString;
  corner_radii: CornerRadii;
}

export interface BorderConfig {
  color: RgbaString;
  corner_radii: CornerRadii;
  width: BorderWidth;
}

export interface TextConfig {
  color: RgbaString;
  format: TextFormat;
  value: string;
}

export interface ClipConfig {
  horizontal: boolean;
  vertical: boolean;
}

interface RenderCommandBase {
  id: number;
  /** Unique per command and stable across frames (id, command type and occurrence) */
  key: number;
  z_index: number;
  bounding_box: BoundingBox;
  changes: ChangeFlags;
  t: string;
}

export interface RectCommand extends RenderCommandBase {
  t: "RECT";
  config: RectangleConfig;
}

export interface BorderCommand extends RenderCommandBase {
  t: "BORDER";
  config: BorderConfig;
}

export interface TextCommand extends RenderCommandBase {
  t: "TEXT";
  config: TextConfig;
}

export interface ScissorStartCommand extends RenderCommandBase {
  t: "S_START";
  config: ClipConfig;
}

export interface ScissorEndCommand extends RenderCommandBase {
  t: "S_END";
}

export interface ImageCommand<T> extends RenderCommandBase {
  t: "IMG";
  config: T;
}

export interface CustomCommand<T> extends RenderCommandBase {
  t: "CUSTOM";
  config: T;
}

export interface NoneCommand extends RenderCommandBase {
  t: "NONE";
}

export interface RenderCommandWithConfig {
    config: any
}

export type RenderCommand<TImage, TCustom> =
  | RectCommand
  | BorderCommand
  | TextCommand
  | ScissorStartCommand
  | ScissorEndCommand
  | NoneCommand
  | ImageCommand<TImage>
  | CustomCommand<TCustom>;

export interface Font  {
     
    fontFamily: string,
    fontClass: string[],
    fontStyleMod: (e: HTMLElement, c: RgbaString, f: TextFormat) => void;
    
}

export abstract class HTMLRenderer<TImage = {}, TCustom = {}> {
    
    /** Html element of each render command by its key */
    elementCache = new Map<string, HTMLElement>()

    tmp: HTMLElement

    root: HTMLElement

    fonts: Font[]

    canvasContext: CanvasRenderingContext2D

    /**
     * 
     * @param {*} root Root html element that clay renders inside of (width and height of this element will be used to dynamically size the viewport)
     * @param {*} tempElement Html element used to set text on to measure it
     */
    constructor(root: HTMLElement, tempElement: HTMLElement, canvasContext: CanvasRenderingContext2D, fonts: Font[], ) {
        this.root = root;
        this.tmp = tempElement;
        this.canvasContext = canvasContext;
        this.fonts = fonts;
    }

    abstract renderImage(config: ImageCommand<TImage>, element: HTMLImageElement): void;

    abstract renderCustom(config: CustomCommand<TCustom>, element: HTMLElement): void;

    setElementBackgroundColorAndRadius(element: HTMLElement, cornerRadius: [number, number, number, number], backgroundColor: string) {

        element.style.backgroundColor = backgroundColor;

        if (cornerRadius[0] > 0) {
            element.style.borderTopLeftRadius = cornerRadius[0] + 'px';
        }
        if (cornerRadius[1] > 0) {
            element.style.borderTopRightRadius = cornerRadius[1]+ 'px';
        }
        if (cornerRadius[2] > 0) {
            element.style.borderBottomLeftRadius = cornerRadius[2] + 'px';
        }
        if (cornerRadius[3] > 0) {
            element.style.borderBottomRightRadius = cornerRadius[3] + 'px';
        }
    }

    renderHtml(renderCommands: RenderCommand<TImage, TCustom>[], deleted: string[]) {

        // console.log(renderCommands)

        const elementCache = this.elementCache;

        for(const key of deleted){

            const element = elementCache.get(key);

            if (!element)
                continue;

            element.remove()
            elementCache.delete(key)
        }

        let scissorStack = [{ nextAllocation: { x: 0, y: 0, bbox_change: false }, element: this.root, nextElementIndex: 0}];

        for (const renderCommand of renderCommands) {

            // Scissor end only closes the scissor element, it has no element itself
            if (renderCommand.t === "S_END") {
                scissorStack.pop();
                continue;
            }

            let parentElement = scissorStack[scissorStack.length - 1];
            const key = renderCommand.key.toString();
            let element = elementCache.get(key);

            // Element not in cache yet -> create
            if (!element) {
                element = document.createElement(renderCommand.t === "IMG" ? 'IMG' : 'div');
                element.id = renderCommand.id.toString();

                if (renderCommand.t === "S_START") {
                    element.style.overflow = 'hidden';
                }

                elementCache.set(key, element);
            }

            let orderChange = parentElement.element.children[parentElement.nextElementIndex] !== element;

            if (orderChange) {
                if (parentElement.nextElementIndex === 0) {
                    parentElement.element.insertAdjacentElement('afterbegin', element);
                } else {
                    parentElement.element.children[parentElement.nextElementIndex - 1].after(element);
                }
            }

            parentElement.nextElementIndex++;

            let parent_change = parentElement.nextAllocation.bbox_change ?? false;

            let bbox_change = false;

            if (renderCommand.changes[0] > 0 || orderChange || parent_change){
                let offsetX = parentElement?.nextAllocation.x ?? 0;
                let offsetY = parentElement?.nextAllocation.y ?? 0;

                const posX = Math.round(renderCommand.bounding_box.x - offsetX)
                const posY = Math.round(renderCommand.bounding_box.y - offsetY)

                element.style.zIndex = renderCommand.z_index.toString();

                element.style.transform = `translate(${posX}px, ${posY}px)`

                bbox_change = true;
            }
        
            if (renderCommand.changes[1] > 0){
                element.style.width = Math.round(renderCommand.bounding_box.width) + 'px';
                element.style.height = Math.round(renderCommand.bounding_box.height) + 'px';

                bbox_change = true;
            }

            switch(renderCommand.t){
                case ("S_START"): {
                    scissorStack.push({ nextAllocation: { x: renderCommand.bounding_box.x, y: renderCommand.bounding_box.y, bbox_change: bbox_change }, element, nextElementIndex: 0 });
                    break;
                }
            }

            if (renderCommand.changes[2] <= 0)
                continue;

            let config = (renderCommand as RenderCommandWithConfig).config;

            // note: commandType is packed to uint8_t and has 3 garbage bytes of padding
            switch (renderCommand.t) {
                case ('NONE'): {
                    break;
                }
                case ('RECT'): {

                    this.setElementBackgroundColorAndRadius(element, config.corner_radii, config.color);

                    break;
                }
                case ('BORDER'): {
                    let color = config.color;

                    if (config.width[0] > 0) {
                        element.style.borderTop = `${config.width[0]}px solid ${color}`
                    }
                    if (config.width[1] > 0) {
                        element.style.borderRight = `${config.width[1]}px solid ${color}`
                    }
                    if (config.width[2]> 0) {
                        element.style.borderBottom = `${config.width[2]}px solid ${color}`
                    }
                    if (config.width[3] > 0) {
                        element.style.borderLeft = `${config.width[3]}px solid ${color}`
                    }
                    if (config.corner_radii[0] > 0) {
                        element.style.borderTopLeftRadius = config.corner_radii[0] + 'px';
                    }
                    if (config.corner_radii[1] > 0) {
                        element.style.borderTopRightRadius = config.corner_radii[0] + 'px';
                    }
                    if (config.corner_radii[2] > 0) {
                        element.style.borderBottomLeftRadius = config.corner_radii[0] + 'px';
                    }
                    if (config.corner_radii[3] > 0) {
                        element.style.borderBottomRightRadius = config.corner_radii[0] + 'px';
                    }
                    break;
                }
                case ('TEXT'): {

                    
                    const GLOBAL_FONT_SCALING_FACTOR = 1;
                    const config = renderCommand.config;
                
                    element.className = 'text';
                    let fontSize = Math.round(config.format[1] * GLOBAL_FONT_SCALING_FACTOR);
                    element.style.color = config.color;

                    element.style.fontFamily = this.fonts[config.format[0]].fontFamily;

                    element.style.fontSize = fontSize + 'px';

                    this.fonts[config.format[0]].fontStyleMod(element, config.color, config.format)

                    // Toki pona:

                    let text = config.value

                    text = text.replace('<tp>', '<span style="font-family:NasinNanpa;">')
                    text = text.replace('</tp>', '</span>')


                    // console.log(config)
                    element.innerHTML = text;

                    break;
                }
                case ("S_START"): {
                    // Only clips (overflow: hidden is set on creation). Scrolling is done by
                    // clay (Clay_UpdateScrollContainers + childOffset), native scrolling
                    // would move the content without clay knowing: culled elements would
                    // be missing and pointer positions would be off
                    break;
                }

                case ("IMG"): {

                    this.renderImage(renderCommand, element as HTMLImageElement);
                    break;
                }
                case ("CUSTOM"): {
                    
                    this.renderCustom(renderCommand, element);
                    break;
                }
            }
        }
    }

    makeMeasureText(){

        const tmp = this.tmp;
        const ctx = this.canvasContext;

        let measureText = (text: string, cfg: TextFormat) => {
            
            tmp.innerHTML = text
            const strippedText = tmp.textContent || tmp.innerText || ""

            ctx.font = `${Math.round(cfg[1])}px ${this.fonts[cfg[0]].fontFamily}`;
            
            let metrics = ctx.measureText(strippedText);

            return [ metrics.width, metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent ];
        }

        return measureText;
    }
}