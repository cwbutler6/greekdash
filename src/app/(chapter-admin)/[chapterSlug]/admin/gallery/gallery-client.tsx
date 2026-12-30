'use client';

import { chapterImageSrc, IMAGE_TYPES, IMAGE_TYPES_ERROR, MAX_PHOTO_SIZE } from '@/lib/chapter-images';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Trash2, Upload, Edit, Plus } from 'lucide-react';
import { toast } from 'sonner';

interface GalleryImage {
  id: string;
  url: string;
  caption: string | null;
  createdAt: string;
}

interface GalleryClientProps {
  chapterSlug: string;
}

export default function GalleryClient({ chapterSlug }: GalleryClientProps) {
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedImage, setSelectedImage] = useState<GalleryImage | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadCaption, setUploadCaption] = useState('');
  const [savingCaption, setSavingCaption] = useState(false);
  const [editCaption, setEditCaption] = useState('');

  // Fetch gallery images
  const fetchImages = async () => {
    try {
      const response = await fetch(`/api/chapters/${chapterSlug}/gallery?pageSize=1000`);
      if (response.ok) {
        const data = await response.json();
        setImages(data.images);
      } else {
        toast.error('Failed to fetch gallery images');
      }
    } catch (error) {
      console.error('Error fetching images:', error);
      toast.error('Failed to fetch gallery images');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchImages();
  }, [chapterSlug]);

  // The file box is empty when the dialog opens again, so forget the file too
  const closeUploadDialog = () => {
    setUploadDialogOpen(false);
    setUploadFile(null);
    setUploadCaption('');
  };

  // Handle file upload
  const handleUpload = async () => {
    if (!uploadFile) {
      toast.error('Please select a file');
      return;
    }
    if (!IMAGE_TYPES.includes(uploadFile.type)) {
      toast.error(IMAGE_TYPES_ERROR);
      return;
    }
    if (uploadFile.size > MAX_PHOTO_SIZE) {
      toast.error('Pictures can be up to 10MB');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      formData.append('caption', uploadCaption);

      const response = await fetch(`/api/chapters/${chapterSlug}/gallery/upload`, {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const newImage = await response.json();
        setImages(prev => [newImage, ...prev]);
        closeUploadDialog();
        toast.success('Image uploaded successfully');
      } else {
        const error = await response.json();
        toast.error(error.error || 'Failed to upload image');
      }
    } catch (error) {
      console.error('Error uploading image:', error);
      toast.error('Failed to upload image');
    } finally {
      setUploading(false);
    }
  };

  // Handle caption edit
  const handleEditCaption = async () => {
    if (!selectedImage) return;

    setSavingCaption(true);
    try {
      const response = await fetch(`/api/chapters/${chapterSlug}/gallery/${selectedImage.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ caption: editCaption }),
      });

      if (response.ok) {
        const updatedImage = await response.json();
        setImages(prev => prev.map(img => img.id === selectedImage.id ? updatedImage : img));
        setEditDialogOpen(false);
        setSelectedImage(null);
        setEditCaption('');
        toast.success('Caption updated successfully');
      } else {
        const error = await response.json();
        toast.error(error.error || 'Failed to update caption');
      }
    } catch (error) {
      console.error('Error updating caption:', error);
      toast.error('Failed to update caption');
    } finally {
      setSavingCaption(false);
    }
  };

  // Handle image deletion
  const handleDelete = async (imageId: string) => {
    if (!confirm('Are you sure you want to delete this image?')) return;

    try {
      const response = await fetch(`/api/chapters/${chapterSlug}/gallery/${imageId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        setImages(prev => prev.filter(img => img.id !== imageId));
        toast.success('Image deleted successfully');
      } else {
        const error = await response.json();
        toast.error(error.error || 'Failed to delete image');
      }
    } catch (error) {
      console.error('Error deleting image:', error);
      toast.error('Failed to delete image');
    }
  };

  // Open edit dialog
  const openEditDialog = (image: GalleryImage) => {
    setSelectedImage(image);
    setEditCaption(image.caption || '');
    setEditDialogOpen(true);
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {[...Array(6)].map((_, i) => (
          <Card key={i} className="animate-pulse">
            <div className="aspect-square bg-muted rounded-t-lg" />
            <CardContent className="p-4">
              <div className="h-4 bg-muted rounded mb-2" />
              <div className="h-3 bg-muted rounded w-2/3" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Upload Button */}
      <div className="flex justify-between items-center">
        <div>
          <Badge variant="secondary">{images.length} {images.length === 1 ? 'image' : 'images'}</Badge>
        </div>
        <Dialog open={uploadDialogOpen}
          onOpenChange={(open) => {
            if (open) setUploadDialogOpen(true);
            else if (!uploading) closeUploadDialog();
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Upload Image
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Upload Gallery Image</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="file">Image File</Label>
                <Input
                  id="file"
                  type="file"
                  accept={IMAGE_TYPES.join(',')}
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                />
              </div>
              <div>
                <Label htmlFor="caption">Caption (Optional)</Label>
                <Textarea
                  id="caption"
                  placeholder="Enter a caption for this image..."
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                />
              </div>
              <div className="flex justify-end space-x-2">
                <Button
                  variant="outline"
                  onClick={closeUploadDialog}
                  disabled={uploading}
                >
                  Cancel
                </Button>
                <Button onClick={handleUpload} disabled={uploading || !uploadFile}>
                  {uploading ? (
                    <>
                      <Upload className="h-4 w-4 mr-2 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4 mr-2" />
                      Upload
                    </>
                  )}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Gallery Grid */}
      {images.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Upload className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No images yet</h3>
            <p className="text-muted-foreground text-center mb-4">
              Upload your first image to get started with your chapter gallery.
            </p>
            <Button onClick={() => setUploadDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Upload Image
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {images.map((image) => (
            <Card key={image.id} className="overflow-hidden pt-0">
              <div className="aspect-square relative">
                <img
                  src={chapterImageSrc(image.url)}
                  alt={image.caption || 'Gallery image'}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2 right-2 flex space-x-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openEditDialog(image)}
                    aria-label="Edit caption"
                  >
                    <Edit className="h-3 w-3" />
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => handleDelete(image.id)}
                    aria-label="Delete image"
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
              <CardContent className="p-4">
                <p className="text-sm text-muted-foreground break-words">
                  {image.caption || 'No caption'}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {new Date(image.createdAt).toLocaleDateString()}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Edit Caption Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Caption</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="edit-caption">Caption</Label>
              <Textarea
                id="edit-caption"
                placeholder="Enter a caption for this image..."
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
              />
            </div>
            <div className="flex justify-end space-x-2">
              <Button
                variant="outline"
                onClick={() => setEditDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button onClick={handleEditCaption} disabled={savingCaption}>
                <Edit className="h-4 w-4 mr-2" />
                Update Caption
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}