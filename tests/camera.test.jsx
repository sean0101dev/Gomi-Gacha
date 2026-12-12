import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CameraCapture } from '../src/camera/CameraCapture.jsx';
import { captureFrame } from '../src/camera/capture.js';

let stop, getUserMedia, draw;
function deferred() { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; }
function ready() { fireEvent.loadedData(screen.getByLabelText('Live camera view')); }
async function open() { fireEvent.click(screen.getByText('Open camera')); await waitFor(() => expect(getUserMedia).toHaveBeenCalled()); await act(async () => {}); ready(); }
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
    if (this.classList.contains('camera-capture__guide')) {
      const x = parseFloat(this.style.left), y = parseFloat(this.style.top);
      return { left: x, top: y, width: parseFloat(this.style.width), height: parseFloat(this.style.height) };
    }
    return { left: 0, top: 0, width: 360, height: 480 };
  });
  stop = vi.fn();
  getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop }], getVideoTracks: () => [{ addEventListener: vi.fn() }] });
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(2);
  vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(1920);
  vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(1080);
  draw = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: draw });
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(cb => cb(new Blob(['jpeg'], { type: 'image/jpeg' })));
  URL.createObjectURL = vi.fn().mockReturnValue('blob:photo');
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

describe('capture flow', () => {
  it('waits for a frame, captures only the guide once, stops the camera and resets', async () => {
    const onCapture = vi.fn(), onReset = vi.fn();
    render(<CameraCapture onCapture={onCapture} onReset={onReset} />);
    fireEvent.click(screen.getByText('Open camera'));
    await act(async () => {});
    expect(screen.queryByText('Take photo')).toBeNull();
    ready();
    fireEvent.click(screen.getByText('Take photo'));
    await screen.findByAltText('Captured items for this scan');
    expect(draw).toHaveBeenCalledWith(screen.getByLabelText('Live camera view'), 528, 108, 864, 864, 0, 0, 864, 864);
    expect(onCapture).toHaveBeenCalledTimes(1);
    expect(onCapture.mock.calls[0][0]).toMatchObject({ width: 864, height: 864 });
    expect(onCapture.mock.calls[0][0].blob.size).toBeGreaterThan(0);
    expect(stop).toHaveBeenCalled();
    expect(screen.getByText(/Recognition is not connected yet/)).toBeTruthy();
    expect(screen.queryByLabelText('Square crop guide')).toBeNull();
    expect(URL.createObjectURL).toHaveBeenCalledWith(onCapture.mock.calls[0][0].blob);
    fireEvent.click(screen.getByText('Retake'));
    expect(onReset).toHaveBeenCalledOnce();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo');
    await act(async () => {}); ready();
    expect(screen.getByText('Take photo')).toBeTruthy();
    expect(screen.getByLabelText('Square crop guide')).toBeTruthy();
  });
  it('hands off for recognition only when Scan is tapped, never on Take photo or Retake', async () => {
    const onScan = vi.fn(), onCapture = vi.fn();
    render(<CameraCapture onScan={onScan} onCapture={onCapture} labels={{ scan: 'スキャン' }} />);
    await open();
    fireEvent.click(screen.getByText('Take photo'));
    await screen.findByAltText('Captured items for this scan');
    expect(onCapture).toHaveBeenCalledOnce();
    expect(onScan).not.toHaveBeenCalled();
    expect(screen.getByText(/Retake it if needed/)).toBeTruthy();
    fireEvent.click(screen.getByText('Retake'));
    await act(async () => {}); ready();
    expect(onScan).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Take photo'));
    await screen.findByAltText('Captured items for this scan');
    fireEvent.click(screen.getByText('スキャン'));
    fireEvent.click(screen.getByText('スキャン'));
    expect(onScan).toHaveBeenCalledOnce();
    expect(onScan.mock.calls[0][0]).toMatchObject({ width: 864, height: 864 });
    expect(onScan.mock.calls[0][0].blob).toBe(onCapture.mock.calls[1][0].blob);
  });
  it('shows permission recovery and allows another request', async () => {
    getUserMedia.mockRejectedValueOnce({ name: 'NotAllowedError' });
    render(<CameraCapture />);
    fireEvent.click(screen.getByText('Open camera'));
    await screen.findByText(/Camera access was blocked/);
    fireEvent.click(screen.getByText('Try camera again'));
    await act(async () => {}); ready();
    expect(screen.getByText('Take photo')).toBeTruthy();
  });
  it('blocks insecure origins without requesting media', () => {
    Object.defineProperty(window, 'isSecureContext', { value: false });
    render(<CameraCapture />);
    fireEvent.click(screen.getByText('Open camera'));
    expect(screen.getByText(/trusted HTTPS/)).toBeTruthy();
    expect(getUserMedia).not.toHaveBeenCalled();
  });
  it('stops a stream arriving after cancel', async () => {
    const request = deferred(); getUserMedia.mockReturnValue(request.promise);
    render(<CameraCapture />);
    fireEvent.click(screen.getByText('Open camera'));
    fireEvent.click(screen.getByText('Cancel'));
    await act(async () => request.resolve({ getTracks: () => [{ stop }] }));
    expect(stop).toHaveBeenCalledOnce();
    expect(screen.getByText('Open camera')).toBeTruthy();
  });
  it('ignores a late capture after unmount and stops active tracks', async () => {
    const encoded = deferred();
    HTMLCanvasElement.prototype.toBlob.mockImplementation(cb => encoded.promise.then(cb));
    const onCapture = vi.fn();
    const view = render(<CameraCapture onCapture={onCapture} />);
    await open(); fireEvent.click(screen.getByText('Take photo')); view.unmount();
    await act(async () => encoded.resolve(new Blob(['photo'], { type: 'image/jpeg' })));
    expect(stop).toHaveBeenCalled(); expect(onCapture).not.toHaveBeenCalled();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
  it('keeps live view available after an empty capture', async () => {
    HTMLCanvasElement.prototype.toBlob.mockImplementation(cb => cb(null));
    render(<CameraCapture />); await open(); fireEvent.click(screen.getByText('Take photo'));
    await screen.findByText(/photo was empty/);
    expect(screen.getByText('Take photo').disabled).toBe(false);
  });
  it('stops the camera when the page is hidden', async () => {
    render(<CameraCapture />); await open();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    fireEvent(document, new Event('visibilitychange'));
    expect(stop).toHaveBeenCalled(); expect(screen.getByText('Open camera')).toBeTruthy();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  });
  it('rejects an undecoded frame', async () => {
    await expect(captureFrame({ readyState: 1, videoWidth: 1920, videoHeight: 1080 })).rejects.toThrow(/not ready/);
  });
});
