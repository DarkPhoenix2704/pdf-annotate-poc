// PDF Annotation Library built on top of pdf.js
class PDFAnnotationLib {
    constructor(pdfContainer, options = {}) {
        this.container = pdfContainer;
        this.annotations = new Map();
        this.currentTool = 'cursor';
        this.isDrawing = false;
        this.currentAnnotation = null;
        this.drawingStartPos = null;

        this.defaultStyles = {
            highlight: {
                color: 'rgba(255, 255, 0, 0.3)',
                type: 'highlight'
            },
            rectangle: {
                color: 'rgba(255, 0, 0, 0.3)',
                borderColor: '#ff0000',
                type: 'rectangle'
            },
            text: {
                color: '#000000',
                fontSize: '12px',
                type: 'text'
            },
            freehand: {
                color: '#ff0000',
                lineWidth: 2,
                type: 'freehand'
            }
        };

        this.initializeEventListeners();
    }

    initializeEventListeners() {
        this.container.addEventListener('mousedown', this.handleMouseDown.bind(this));
        this.container.addEventListener('mousemove', this.handleMouseMove.bind(this));
        this.container.addEventListener('mouseup', this.handleMouseUp.bind(this));
        // Prevent text selection while drawing
        this.container.addEventListener('selectstart', (e) => {
            if (this.currentTool !== 'cursor') e.preventDefault();
        });
    }

    getMousePosition(event) {
        const rect = event.target.getBoundingClientRect();
        return {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
        };
    }

    handleMouseDown(event) {
        const pos = this.getMousePosition(event);
        this.isDrawing = true;
        this.drawingStartPos = pos;

        switch (this.currentTool) {
            case 'freehand':
                this.startFreehandDrawing(pos);
                break;
            case 'highlight':
            case 'rectangle':
                this.startShapeDrawing(pos);
                break;
            case 'text':
                this.createTextAnnotation(pos);
                break;
            case 'cursor':
                this.handleSelectionStart(event);
                break;
        }
    }

    handleMouseMove(event) {
        if (!this.isDrawing) return;

        const pos = this.getMousePosition(event);

        switch (this.currentTool) {
            case 'freehand':
                this.continueFreehandDrawing(pos);
                break;
            case 'highlight':
            case 'rectangle':
                this.updateShapeDrawing(pos);
                break;
        }
    }

    handleMouseUp(event) {
        if (!this.isDrawing) return;

        const pos = this.getMousePosition(event);

        switch (this.currentTool) {
            case 'freehand':
                this.endFreehandDrawing(pos);
                break;
            case 'highlight':
            case 'rectangle':
                this.endShapeDrawing(pos);
                break;
        }

        this.isDrawing = false;
        this.drawingStartPos = null;
    }

    startFreehandDrawing(pos) {
        const overlay = this.getCurrentPageOverlay();
        const canvas = document.createElement('canvas');
        canvas.style.position = 'absolute';
        canvas.style.top = '0';
        canvas.style.left = '0';
        canvas.width = overlay.offsetWidth;
        canvas.height = overlay.offsetHeight;

        const ctx = canvas.getContext('2d');
        ctx.strokeStyle = this.defaultStyles.freehand.color;
        ctx.lineWidth = this.defaultStyles.freehand.lineWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);

        this.currentAnnotation = {
            canvas,
            ctx,
            points: [pos],
            type: 'freehand'
        };

        overlay.appendChild(canvas);
    }

    continueFreehandDrawing(pos) {
        if (!this.currentAnnotation || !this.currentAnnotation.ctx) return;

        const ctx = this.currentAnnotation.ctx;
        const points = this.currentAnnotation.points;

        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
        points.push(pos);
    }

    endFreehandDrawing(pos) {
        if (!this.currentAnnotation) return;

        const pageNumber = this.getCurrentPageNumber();
        const annotationData = {
            type: 'freehand',
            points: this.currentAnnotation.points,
            color: this.defaultStyles.freehand.color,
            lineWidth: this.defaultStyles.freehand.lineWidth
        };

        this.addAnnotation(pageNumber, annotationData);
        this.currentAnnotation = null;
    }

    startShapeDrawing(pos) {
        const overlay = this.getCurrentPageOverlay();
        const element = document.createElement('div');
        element.className = `annotation annotation-${this.currentTool}`;
        element.style.position = 'absolute';
        element.style.left = `${pos.x}px`;
        element.style.top = `${pos.y}px`;
        element.style.backgroundColor = this.defaultStyles[this.currentTool].color;

        if (this.currentTool === 'rectangle') {
            element.style.border = `2px solid ${this.defaultStyles.rectangle.borderColor}`;
        }

        overlay.appendChild(element);
        this.currentAnnotation = { element, startPos: pos };
    }

    updateShapeDrawing(pos) {
        if (!this.currentAnnotation || !this.currentAnnotation.element) return;

        const element = this.currentAnnotation.element;
        const startPos = this.currentAnnotation.startPos;

        const width = Math.abs(pos.x - startPos.x);
        const height = Math.abs(pos.y - startPos.y);
        const left = Math.min(pos.x, startPos.x);
        const top = Math.min(pos.y, startPos.y);

        element.style.width = `${width}px`;
        element.style.height = `${height}px`;
        element.style.left = `${left}px`;
        element.style.top = `${top}px`;
    }

    endShapeDrawing(pos) {
        if (!this.currentAnnotation) return;

        const pageNumber = this.getCurrentPageNumber();
        const element = this.currentAnnotation.element;
        const annotationData = {
            type: this.currentTool,
            x: parseInt(element.style.left),
            y: parseInt(element.style.top),
            width: parseInt(element.style.width),
            height: parseInt(element.style.height),
            color: this.defaultStyles[this.currentTool].color
        };

        if (this.currentTool === 'rectangle') {
            annotationData.borderColor = this.defaultStyles.rectangle.borderColor;
        }

        element.remove();
        this.addAnnotation(pageNumber, annotationData);
        this.currentAnnotation = null;
    }

    createTextAnnotation(pos) {
        const pageNumber = this.getCurrentPageNumber();
        const annotationData = {
            type: 'text',
            x: pos.x,
            y: pos.y,
            content: '',
            ...this.defaultStyles.text
        };

        const id = this.addAnnotation(pageNumber, annotationData);
        const element = this.container.querySelector(`[data-id="${id}"]`);
        if (element) {
            element.focus();
        }
    }

    getCurrentPageOverlay() {
        return this.container.querySelector('.annotation-overlay');
    }
    getCurrentPageNumber() {
        // For simplicity, assuming single page. Extend for multi-page support
        return 1;
    }

    async loadDocument(pdfUrl) {
        const loadingTask = pdfjsLib.getDocument(pdfUrl);
        this.pdfDocument = await loadingTask.promise;
        return this.pdfDocument;
    }

    async renderPage(pageNumber) {
        const page = await this.pdfDocument.getPage(pageNumber);
        const viewport = page.getViewport({ scale: this.scale });

        // Create canvas for PDF page
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.width = viewport.width;
        canvas.height = viewport.height;

        // Create overlay for annotations
        const overlay = document.createElement('div');
        overlay.className = 'annotation-overlay';
        overlay.style.position = 'absolute';
        overlay.style.top = '0';
        overlay.style.left = '0';
        overlay.style.width = `${viewport.width}px`;
        overlay.style.height = `${viewport.height}px`;

        // Add both to container
        const pageContainer = document.createElement('div');
        pageContainer.className = 'page-container';
        pageContainer.style.position = 'relative';
        pageContainer.appendChild(canvas);
        pageContainer.appendChild(overlay);
        this.container.appendChild(pageContainer);

        // Render PDF page
        const renderContext = {
            canvasContext: context,
            viewport: viewport
        };

        await page.render(renderContext);
        this.renderAnnotations(pageNumber, overlay);
    }

    initializeEventListeners() {
        this.container.addEventListener('mousedown', this.handleMouseDown.bind(this));
        this.container.addEventListener('mousemove', this.handleMouseMove.bind(this));
        this.container.addEventListener('mouseup', this.handleMouseUp.bind(this));
    }

    handleMouseDown(event) {
        if (this.currentTool === 'cursor') {
            this.handleSelectionStart(event);
        } else {
            this.handleAnnotationStart(event);
        }
    }

    handleMouseMove(event) {
        if (this.isDrawing) {
            this.handleAnnotationDrag(event);
        }
    }

    handleMouseUp(event) {
        if (this.isDrawing) {
            this.handleAnnotationEnd(event);
        }
    }

    handleSelectionStart(event) {
        const target = event.target.closest('.annotation');
        if (target) {
            this.selectedAnnotation = target;
            this.startDrag = {
                x: event.clientX,
                y: event.clientY,
                originalX: parseInt(target.style.left),
                originalY: parseInt(target.style.top)
            };
        }
    }

    addAnnotation(pageNumber, annotation) {
        if (!this.annotations.has(pageNumber)) {
            this.annotations.set(pageNumber, []);
        }

        const pageAnnotations = this.annotations.get(pageNumber);
        const annotationId = `annotation-${Date.now()}`;

        const newAnnotation = {
            id: annotationId,
            ...annotation,
            ...this.defaultStyles[annotation.type]
        };

        pageAnnotations.push(newAnnotation);
        this.renderAnnotation(pageNumber, newAnnotation);

        return annotationId;
    }

    renderAnnotation(pageNumber, annotation) {
        const overlay = this.container.querySelector(`#page-${pageNumber} .annotation-overlay`);
        if (!overlay) return;

        const element = document.createElement('div');
        element.className = `annotation annotation-${annotation.type}`;
        element.dataset.id = annotation.id;

        switch (annotation.type) {
            case 'highlight':
                element.style.backgroundColor = annotation.color;
                element.style.position = 'absolute';
                element.style.left = `${annotation.x}px`;
                element.style.top = `${annotation.y}px`;
                element.style.width = `${annotation.width}px`;
                element.style.height = `${annotation.height}px`;
                break;

            case 'text':
                element.contentEditable = true;
                element.style.position = 'absolute';
                element.style.left = `${annotation.x}px`;
                element.style.top = `${annotation.y}px`;
                element.style.color = annotation.color;
                element.style.fontSize = annotation.fontSize;
                element.textContent = annotation.content || '';
                break;

            case 'rectangle':
                element.style.position = 'absolute';
                element.style.left = `${annotation.x}px`;
                element.style.top = `${annotation.y}px`;
                element.style.width = `${annotation.width}px`;
                element.style.height = `${annotation.height}px`;
                element.style.backgroundColor = annotation.color;
                element.style.border = `2px solid ${annotation.borderColor}`;
                break;
        }

        overlay.appendChild(element);
    }

    renderAnnotations(pageNumber) {
        const annotations = this.annotations.get(pageNumber) || [];
        annotations.forEach(annotation => this.renderAnnotation(pageNumber, annotation));
    }

    updateAnnotation(annotationId, updates) {
        for (const [pageNumber, annotations] of this.annotations.entries()) {
            const annotation = annotations.find(a => a.id === annotationId);
            if (annotation) {
                Object.assign(annotation, updates);
                // Remove old rendering and re-render
                const element = this.container.querySelector(`[data-id="${annotationId}"]`);
                if (element) element.remove();
                this.renderAnnotation(pageNumber, annotation);
                break;
            }
        }
    }

    deleteAnnotation(annotationId) {
        for (const [pageNumber, annotations] of this.annotations.entries()) {
            const index = annotations.findIndex(a => a.id === annotationId);
            if (index !== -1) {
                annotations.splice(index, 1);
                const element = this.container.querySelector(`[data-id="${annotationId}"]`);
                if (element) element.remove();
                break;
            }
        }
    }

    setTool(toolName) {
        this.currentTool = toolName;
    }

    exportAnnotations() {
        return Array.from(this.annotations.entries()).map(([pageNumber, annotations]) => ({
            pageNumber,
            annotations: annotations.map(({id, type, x, y, width, height, content, color}) => ({
                id, type, x, y, width, height, content, color
            }))
        }));
    }

    importAnnotations(annotationsData) {
        this.annotations.clear();
        annotationsData.forEach(({pageNumber, annotations}) => {
            this.annotations.set(pageNumber, annotations);
            this.renderAnnotations(pageNumber);
        });
    }
}